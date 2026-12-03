/**
 * ACP 模型与外部 ACP 子智能体通道支持回归测试。
 *
 * 覆盖两条 ACP 路径：
 * 1. ACP LLM 提供方（如 `antigravity-acp`）：目录识别、白名单延后自动同步、
 *    思考等级对象归一化、团队握手快速失败与自报后优雅收尾（不误触 ACP 取消宽限）；
 * 2. 外部 ACP 子智能体通道（如 `cursor`、`acp`）：按能力裁剪 `agentOptions`/`maxDepth`、
 *    自动跳过本地原生团队模式、提示词去掉 `foreman_report`、路由回显与名册展示；
 * 3. 工具输出 schema 对 `budget`/`usage`/`deliveryRedo` 的 `null` 兼容；
 * 4. 浏览器端 ACP 分组下拉、一键添加 ACP 力工与主题切换。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';

import {
    isAcpProvider,
    readCatalog,
    readEfforts,
    readSubagentProviderDetails,
} from '../lib/catalog.js';
import { ForemanStore, normalizeMember, DEFAULT_POLICY } from '../lib/store.js';
import { rosterRoutes } from '../lib/whitelist.js';
import { apply } from '../lib/index.js';
import { ForemanEngine, buildPrompt } from '../lib/engine.js';
import { createTeamRunner } from '../lib/team.js';
import { routeFromSession } from '../lib/team-session.js';
import { foremanTools } from '../lib/tools.js';
import { renderPage } from '../lib/page.js';

test('catalog：识别 ACP LLM 提供方与外部 ACP subagent 能力', async () => {
    assert.equal(isAcpProvider('antigravity-acp'), true);
    assert.equal(isAcpProvider('custom', 'Antigravity (ACP)'), true);
    assert.equal(isAcpProvider('workbuddy', 'WorkBuddy'), false);

    const providers = new Map([
        ['spawn', {
            name: 'spawn',
            capabilities: { agentOptions: true, depthLimit: true, outputSchema: true },
            prepareContinuable: async () => ({}),
        }],
        ['fork', {
            name: 'fork',
            inheritsParentContext: true,
            capabilities: { agentOptions: true, depthLimit: true },
            prepareContinuable: async () => ({}),
        }],
        ['cursor', {
            name: 'cursor',
            inheritsParentContext: false,
            capabilities: { agentOptions: false, depthLimit: false, outputSchema: false },
            start: async () => ({}),
        }],
        ['acp', {
            name: 'acp',
            inheritsParentContext: false,
            capabilities: { agentOptions: false, depthLimit: false, outputSchema: false },
            start: async () => ({}),
        }],
    ]);
    const llm = {
        listProviders: () => [
            { id: 'antigravity-acp', name: 'Antigravity (ACP)' },
            { id: 'workbuddy', name: 'WorkBuddy' },
        ],
        listModels: async (id) => id === 'antigravity-acp'
            ? [{ id: 'gemini-4-neon', name: 'Gemini 4 Neon' }]
            : [{ id: 'deepseek-v4.1-flash', name: 'DeepSeek-V4.1-Flash' }],
        resolveModelInfo: async () => ({
            reasoning: {
                efforts: [{ id: 'low', name: 'Low' }, { id: 'xhigh', name: 'Extra' }],
                defaultEffort: { toString: () => 'high' },
            },
        }),
    };
    const ctx = {
        get(name) {
            if (name === 'llm') return llm;
            if (name === 'subagents') return { list: () => [...providers.keys()], getProvider: (k) => providers.get(k) };
            return undefined;
        },
    };

    const cat = await readCatalog(ctx);
    assert.equal(cat.providers[0].id, 'antigravity-acp');
    assert.equal(cat.providers[0].isAcp, true);
    assert.equal(cat.providers[1].isAcp, false);

    const details = readSubagentProviderDetails(ctx);
    const byName = new Map(details.map(d => [d.name, d]));
    assert.equal(byName.get('spawn').isExternal, false);
    assert.equal(byName.get('spawn').supportsAgentOptions, true);
    assert.equal(byName.get('fork').kind, 'fork');
    assert.equal(byName.get('cursor').isExternal, true);
    assert.equal(byName.get('cursor').supportsAgentOptions, false);
    assert.equal(byName.get('cursor').supportsDepthLimit, false);
    assert.equal(byName.get('acp').kind, 'external-acp');

    const efforts = await readEfforts(ctx, 'antigravity-acp', 'gemini-4-neon');
    assert.equal(efforts.defaultEffort, 'high');
    assert.equal(efforts.efforts.length, 2);
});

test('store & whitelist：subagentProvider 仅非空落盘，且不混入 LLM 白名单', () => {
    const plain = normalizeMember({ name: '力工-普通', provider: 'antigravity-acp', model: 'gemini-4-neon', reasoningEffort: 'high' });
    assert.equal(Object.hasOwn(plain, 'subagentProvider'), false, '未指定通道时不增加多余字段');

    const ext = normalizeMember({ name: '力工-Cursor', provider: '', model: '', subagentProvider: 'cursor' });
    assert.equal(ext.subagentProvider, 'cursor');
    assert.equal(ext.provider, '');
    assert.equal(ext.model, '');

    assert.throws(() => normalizeMember({ name: 'bad', provider: '', model: '', subagentProvider: 'bad\nname' }), /控制字符/);

    const routes = rosterRoutes([plain, ext]);
    assert.deepEqual(routes, [{ provider: 'antigravity-acp', model: 'gemini-4-neon' }]);
});

test('startup：subagentModelSelection 延后挂载时通过 ctx.inject 自动同步 ACP 名册路由', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'foreman-acp-sync-'));
    try {
        const store = new ForemanStore(dir);
        store.saveMembers([
            { name: '力工-ACP', provider: 'antigravity-acp', model: 'gemini-4-neon', reasoningEffort: 'high' },
        ]);

        const WRITE = Symbol.for('cosmokit.volatile.write');
        let enabledVal = false;
        let allowedVal = [];
        const makeRef = (get, set) => ({ get, [WRITE]: set });
        const whitelistService = {
            config: {
                enabled: makeRef(() => enabledVal, (v) => { enabledVal = v; }),
                allowedModels: makeRef(() => allowedVal, (v) => { allowedVal = v; }),
            },
        };

        let deferredWhitelistCb;
        const ctx = {
            logger: { info() {}, warn() {}, error() {}, debug() {} },
            get(name) {
                if (name === 'tools') return { register: () => () => {} };
                return undefined;
            },
            effect() {},
            inject(names, cb) {
                if (names.includes('subagentModelSelection'))
                    deferredWhitelistCb = cb;
            },
        };

        apply(ctx, { dataDir: dir });
        assert.equal(enabledVal, false, '启动瞬间服务尚未就绪');
        assert.equal(typeof deferredWhitelistCb, 'function', '必须监听 subagentModelSelection 延后挂载');

        deferredWhitelistCb({
            get(name) { return name === 'subagentModelSelection' ? whitelistService : undefined; },
        });
        assert.equal(enabledVal, true);
        assert.deepEqual(allowedVal, [{ provider: 'antigravity-acp', model: 'gemini-4-neon' }]);
    }
    finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

test('engine：外部 ACP 子智能体通道自动绕开团队模式并按能力裁剪 agentOptions / maxDepth', async () => {
    const captured = [];
    const cursorProvider = {
        name: 'cursor',
        inheritsParentContext: false,
        capabilities: { agentOptions: false, outputSchema: false, depthLimit: false },
        start: async () => ({}),
    };
    const subagents = {
        list: () => ['spawn', 'cursor'],
        getProvider: (name) => name === 'cursor' ? cursorProvider : {
            name: 'spawn',
            capabilities: { agentOptions: true, depthLimit: true },
            prepareContinuable: async () => ({}),
        },
        namesOf: () => ({}),
        resolveName: () => '',
        listDescendants: async () => [],
        async startActivation(spec) {
            captured.push(spec);
            return {
                childId: 'cursor-run-1',
                result: Promise.resolve({
                    output: [{ type: 'text', text: '通过 Cursor ACP 完成改动' }],
                    stopReason: 'completed',
                }),
                dispose: async () => {},
            };
        },
    };
    const member = {
        id: 'cursor-worker',
        name: '力工-Cursor',
        role: '力工-Cursor',
        prompt: '',
        provider: '',
        model: '',
        reasoningEffort: '',
        subagentProvider: 'cursor',
        maxParallel: 1,
        enabled: true,
    };
    // 刻意打开 teamMode 且关闭 teamFallback，验证外部 ACP 通道自动直连而不报错。
    const policy = { ...DEFAULT_POLICY, teamMode: true, teamFallback: false, maxDepth: 2, maxRework: 0 };
    const store = {
        members: () => [member],
        policy: () => policy,
        writeArtifact: () => '',
        recordRun: () => true,
        saveRunSnapshot: () => true,
    };
    const engine = new ForemanEngine({
        ctx: { get: (name) => name === 'subagents' ? subagents : undefined },
        store,
        logger: { info() {}, warn() {}, error() {} },
    });

    const run = await engine.dispatch({
        parent: { id: 'lead', session: { id: 'sess-acp' }, options: {} },
        sessionId: 'sess-acp',
        goal: '外部 ACP 验证',
        policy,
        orders: [{ id: 'W1', title: '跑外部 ACP', task: '完成任务', contractor: '力工-Cursor', dependsOn: [] }],
    });

    assert.equal(run.orders[0].status, 'done', run.orders[0].error);
    assert.equal(captured.length, 1);
    assert.equal(captured[0].provider, 'cursor');
    assert.equal('agentOptions' in captured[0], false, '不支持 agentOptions 时必须省略');
    assert.equal('maxDepth' in captured[0], false, '不支持 depthLimit 时必须省略');
    assert.equal(run.orders[0].route, 'acp:cursor');
    assert.equal(run.orders[0].actualRoute, 'acp:cursor');
    assert.equal(run.orders[0].routeMismatch, false);
    assert.equal(run.orders[0].routeNote, '');
    assert.match(run.orders[0].teamNote, /外部 ACP 通道/);
    const promptText = captured[0].prompt[0].text;
    assert.match(promptText, /无需调用 foreman_report/);
    assert.doesNotMatch(promptText, /额外调用一次 `foreman_report`/);

    const extPrompt = buildPrompt({ goal: 'g', order: { id: 'W1', title: 't', task: 'k', accept: '' }, external: true });
    assert.match(extPrompt, /无需调用 foreman_report/);
});

test('engine：显式指定未注册的外部 subagentProvider 时明确报错', async () => {
    const subagents = {
        list: () => ['spawn'],
        getProvider: () => ({ name: 'spawn', capabilities: { agentOptions: true, depthLimit: true }, prepareContinuable: async () => ({}) }),
        startActivation: () => { throw new Error('should not start'); },
    };
    const member = {
        id: 'missing-acp',
        name: '力工-缺失',
        role: '力工-缺失',
        prompt: '',
        provider: '',
        model: '',
        reasoningEffort: '',
        subagentProvider: 'acp',
        maxParallel: 1,
        enabled: true,
    };
    const policy = { ...DEFAULT_POLICY, teamMode: false, maxRework: 0 };
    const store = {
        members: () => [member],
        policy: () => policy,
        writeArtifact: () => '',
        recordRun: () => true,
        saveRunSnapshot: () => true,
    };
    const engine = new ForemanEngine({
        ctx: { get: (name) => name === 'subagents' ? subagents : undefined },
        store,
        logger: { info() {}, warn() {}, error() {} },
    });
    const run = await engine.dispatch({
        parent: { id: 'lead', session: { id: 's1' }, options: {} },
        sessionId: 's1',
        goal: 'g',
        policy,
        orders: [{ id: 'W1', title: 't', task: 'k', contractor: '力工-缺失', dependsOn: [] }],
    });
    assert.equal(run.orders[0].status, 'failed');
    assert.match(run.orders[0].error, /未在宿主注册/);
});

test('team：routeFromSession 兼容品牌化 reasoningEffort，握手失败快速退出，自报后优雅收尾不中断', async () => {
    const parsed = routeFromSession({
        requestHeader: () => ({
            config: {
                provider: 'antigravity-acp',
                model: 'gemini-4-neon',
                reasoningEffort: { id: 'High' },
            },
        }),
    });
    assert.deepEqual(parsed, { provider: 'antigravity-acp', model: 'gemini-4-neon', reasoningEffort: 'High' });

    // 1. 握手期间成员行变 failed 应快速退出，不白等握手预算。
    let failReads = 0;
    const failTeams = {
        isEnabled: () => true,
        async spawnRoutedTeammate() { return { member: { id: 's-fail', name: 'w-fail' } }; },
        spawnTeammate: async () => ({ member: { id: 's-fail', name: 'w-fail' } }),
        listMembers: async () => {
            failReads += 1;
            return failReads <= 2
                ? [{ id: 's-fail', name: 'w-fail', role: 'teammate', status: 'active' }]
                : [{ id: 's-fail', name: 'w-fail', role: 'teammate', status: 'failed', diagnostics: ['AGY_AUTH_REQUIRED'] }];
        },
        sendMessage: async () => {},
    };
    const failSession = { snapshotEvents: () => [], header: { provider: 'antigravity-acp', model: 'gemini-4-neon' } };
    const failCtx = {
        get(name) {
            if (name === 'agentTeams') return failTeams;
            if (name === 'sessions') return { get: () => failSession };
            if (name === 'agents') return { get: () => ({ status: 'running', session: failSession }) };
            return undefined;
        },
    };
    failCtx.root = failCtx;
    const failRunner = createTeamRunner({ ctx: failCtx, handshakeTimeoutMs: 30000 });
    const startedAt = Date.now();
    const failResult = await failRunner.dispatch({
        order: { id: 'W-fail', title: 't', member: { id: 'm1', name: '力工-ACP', provider: 'antigravity-acp', model: 'gemini-4-neon', reasoningEffort: '' } },
        parent: { id: 'lead' },
        prompt: '干活',
        policy: { timeoutSeconds: 10 },
    });
    assert.equal(failResult.ok, false);
    assert.match(failResult.reason, /AGY_AUTH_REQUIRED/);
    assert.ok(Date.now() - startedAt < 5000, '成员失败时必须快速退出而不是等待 30s');

    // 2. 自报后成员在短窗口内自然变 idle：不应触发 teams.interrupt。
    let interrupted = 0;
    let resolveIdle;
    const idlePromise = new Promise(r => { resolveIdle = r; });
    const events = [
        { type: 'user/message', data: { message: { content: [{ type: 'text', text: '待命' }] } } },
        { type: 'assistant/message', data: { message: { content: [{ type: 'text', text: '待命' }] } } },
    ];
    const agent = {
        status: 'running',
        inbox: { nextTurn: [], nextStep: [] },
        session: {
            snapshotEvents: () => events,
            requestHeader: () => ({ config: { provider: 'antigravity-acp', model: 'gemini-4-neon', reasoningEffort: 'High' } }),
        },
        whenIdle: () => idlePromise,
    };
    let spawnedName = '';
    const workOrder = {
        id: 'W-grace',
        title: '优雅收尾',
        member: { id: 'm-acp', name: '力工-ACP', provider: 'antigravity-acp', model: 'gemini-4-neon', reasoningEffort: 'high' },
    };
    const graceTeams = {
        isEnabled: () => true,
        async spawnRoutedTeammate(_p, req) {
            spawnedName = req.name;
            return { member: { id: 's-grace', name: spawnedName } };
        },
        spawnTeammate: async (_p, req) => {
            spawnedName = req.name;
            return { member: { id: 's-grace', name: spawnedName } };
        },
        listMembers: async () => spawnedName ? [{ id: 's-grace', name: spawnedName, role: 'teammate', status: 'active' }] : [],
        sendMessage: async () => {
            setTimeout(() => {
                workOrder.reportOutput = 'ACP_GRACEFUL_DELIVERY';
                workOrder.reportAt = new Date().toISOString();
                setTimeout(() => {
                    agent.status = 'idle';
                    resolveIdle();
                }, 80);
            }, 40);
        },
        interrupt: () => { interrupted += 1; },
        drainMember: async () => agent.status === 'idle',
        createTask: async () => ({ id: 'T1', revision: 1 }),
        updateTask: async () => ({ id: 'T1', revision: 2 }),
    };
    const graceCtx = {
        get(name) {
            if (name === 'agentTeams') return graceTeams;
            if (name === 'agents') return { get: (id) => id === 's-grace' ? agent : undefined };
            if (name === 'sessions') return { get: (id) => id === 's-grace' ? agent.session : undefined };
            return undefined;
        },
    };
    graceCtx.root = graceCtx;
    const graceRunner = createTeamRunner({ ctx: graceCtx, reportSettleGraceMs: 2000 });
    const graceResult = await graceRunner.dispatch({
        order: workOrder,
        parent: { id: 'lead' },
        prompt: '做完',
        policy: { timeoutSeconds: 10 },
    });
    assert.equal(graceResult.ok, true, graceResult.reason);
    assert.equal(graceResult.text, 'ACP_GRACEFUL_DELIVERY');
    assert.equal(interrupted, 0, '自报后自然收尾不应调用 interrupt');
});

test('tools：输出 schema 允许 budget/usage/deliveryRedo 为 null，名册标出 ACP 路由', async () => {
    const members = [
        { id: 'a1', name: '力工-Neon', role: '力工-Neon', prompt: '', enabled: true, provider: 'antigravity-acp', model: 'gemini-4-neon', reasoningEffort: 'xhigh', maxParallel: 1 },
        { id: 'a2', name: '力工-Cursor', role: '力工-Cursor', prompt: '', enabled: true, provider: '', model: '', reasoningEffort: '', subagentProvider: 'cursor', maxParallel: 1 },
    ];
    const store = {
        snapshot: () => ({ members, policy: { ...DEFAULT_POLICY } }),
        members: () => members,
        policy: () => ({ ...DEFAULT_POLICY }),
    };
    const subagents = {
        list: () => ['spawn', 'cursor'],
        getProvider: (name) => name === 'cursor'
            ? { name: 'cursor', capabilities: { agentOptions: false, depthLimit: false }, start: async () => ({}) }
            : { name: 'spawn', capabilities: { agentOptions: true, depthLimit: true }, prepareContinuable: async () => ({}) },
    };
    const engine = new ForemanEngine({ ctx: { get: (n) => n === 'subagents' ? subagents : undefined }, store });
    const tools = foremanTools({ ctx: { get: (n) => n === 'subagents' ? subagents : undefined }, store, engine });
    const byName = new Map(tools.map(t => [t.name, t]));

    const roster = await byName.get('foreman_roster').execute();
    assert.match(roster.summary, /antigravity-acp\/gemini-4-neon \[ACP\]/);
    assert.match(roster.summary, /外部 ACP（cursor）/);
    assert.match(roster.summary, /可用外部 ACP 通道：cursor/);

    for (const name of ['foreman_dispatch', 'foreman_review', 'foreman_status']) {
        const props = byName.get(name).output.schema.properties.orders.items.properties;
        assert.deepEqual(props.budget.type, ['object', 'null'], `${name} budget 须允许 null`);
        assert.deepEqual(props.usage.type, ['object', 'null'], `${name} usage 须允许 null`);
        assert.deepEqual(props.deliveryRedo.type, ['object', 'null'], `${name} deliveryRedo 须允许 null`);
        assert.deepEqual(props.usage.properties.totalTokens.type, ['integer', 'null']);
        assert.deepEqual(props.deliveryRedo.properties.secondChars.type, ['integer', 'null']);
    }
});

const executable = process.env.DSH_BROWSER_EXE;
test('browser: ACP 模型分组、一键添加 ACP 力工、外部 ACP 通道与白名单同步', { skip: !executable, timeout: 60000 }, async () => {
    let synced = false;
    const saves = [];
    let state = {
        ok: true,
        members: [
            { id: 'w1', name: '力工-WB', provider: 'workbuddy', model: 'deepseek-v4.1-flash', reasoningEffort: 'max', prompt: '', maxParallel: 1, enabled: true },
        ],
        policy: { concurrency: 4, timeoutSeconds: 120, maxRework: 1, maxDepth: 1, provider: 'spawn', teamMode: true, teamFallback: false },
        runs: [],
        subagentProviders: ['spawn', 'fork', 'cursor'],
        subagentProviderDetails: [
            { name: 'spawn', label: '本地子会话 (spawn)', kind: 'local', isExternal: false, continuable: true, supportsAgentOptions: true, supportsDepthLimit: true },
            { name: 'cursor', label: 'Cursor ACP (cursor)', kind: 'external-acp', isExternal: true, continuable: false, supportsAgentOptions: false, supportsDepthLimit: false },
        ],
        whitelist: { enabled: false, allowedModels: [], synced: false, rosterRoutes: [{ provider: 'workbuddy', model: 'deepseek-v4.1-flash' }] },
    };
    const catalog = {
        providers: [
            { id: 'workbuddy', name: 'WorkBuddy', isAcp: false, models: [{ id: 'deepseek-v4.1-flash', name: 'DeepSeek-V4.1-Flash' }] },
            { id: 'antigravity-acp', name: 'Antigravity (ACP)', isAcp: true, models: [{ id: 'gemini-4-neon', name: 'Gemini 4 Neon' }, { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5' }] },
        ],
        subagentProviders: state.subagentProviderDetails,
    };
    const server = http.createServer(async (req, res) => {
        const url = new URL(req.url, 'http://localhost');
        res.setHeader('cache-control', 'no-store');
        if (url.pathname === '/') { res.setHeader('content-type', 'text/html; charset=utf-8'); res.end(renderPage()); return; }
        let data;
        if (url.pathname.endsWith('/api/catalog')) data = catalog;
        else if (url.pathname.endsWith('/api/state')) data = state;
        else if (url.pathname.endsWith('/api/efforts')) data = { ok: true, efforts: [{ id: 'low', name: 'Low' }, { id: 'high', name: 'High' }, { id: 'xhigh', name: 'Extra' }], defaultEffort: 'high' };
        else if (url.pathname.endsWith('/api/live')) data = { ok: true, members: [], run: null };
        else if (url.pathname.endsWith('/api/whitelist/sync') && req.method === 'POST') {
            synced = true;
            state = { ...state, whitelist: { ...state.whitelist, synced: true } };
            data = { ok: true, changed: true, routes: state.whitelist.rosterRoutes };
        }
        else if (url.pathname.endsWith('/api/members') && req.method === 'POST') {
            let body = '';
            for await (const chunk of req) body += chunk;
            const input = JSON.parse(body);
            saves.push(input.members);
            state = { ...state, members: input.members };
            data = { ok: true, members: state.members };
        }
        else { res.statusCode = 404; res.end(); return; }
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify(data));
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const url = 'http://127.0.0.1:' + server.address().port + '/?theme=dark';
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'foreman-acp-browser-'));
    const browser = spawn(executable, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
    let socket;
    let serial = 0;
    const pending = new Map();
    const errors = [];
    let call;
    try {
        const endpoint = await new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(Error('Chrome startup timed out')), 15000);
            let text = '';
            browser.once('error', error => { clearTimeout(timer); reject(error); });
            browser.stderr.on('data', chunk => {
                text += chunk;
                const match = /DevTools listening on (ws:\/\/\S+)/.exec(text);
                if (match) { clearTimeout(timer); resolve(match[1]); }
            });
        });
        socket = new WebSocket(endpoint);
        await once(socket, 'open');
        socket.addEventListener('message', event => {
            const message = JSON.parse(event.data);
            if (message.id) {
                const entry = pending.get(message.id);
                if (entry) {
                    pending.delete(message.id);
                    message.error ? entry.reject(Error(message.error.message)) : entry.resolve(message.result);
                }
            }
            if (message.method === 'Runtime.exceptionThrown') errors.push(message.params);
        });
        call = (method, params = {}, sid) => new Promise((resolve, reject) => {
            const id = ++serial;
            pending.set(id, { resolve, reject });
            socket.send(JSON.stringify(sid ? { id, method, params, sessionId: sid } : { id, method, params }));
        });
        const { targetId } = await call('Target.createTarget', { url: 'about:blank' });
        const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true });
        await call('Page.enable', {}, sessionId);
        await call('Runtime.enable', {}, sessionId);
        const evaluate = async expression => {
            const value = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId);
            if (value.exceptionDetails) throw Error(JSON.stringify(value.exceptionDetails));
            return value.result.value;
        };
        const waitFor = expression => evaluate('(async()=>{for(let i=0;i<100;i++){if(' + expression + ')return true;await new Promise(r=>setTimeout(r,30));}throw Error("condition timed out");})()');

        await call('Emulation.setDeviceMetricsOverride', { width: 780, height: 1000, deviceScaleFactor: 1, mobile: false }, sessionId);
        await call('Page.navigate', { url }, sessionId);
        await waitFor('document.querySelectorAll(".contractor").length === 1 && !document.getElementById("add-acp").hidden');

        // 1. 主题同步、开关胶囊尺寸与概览条 ACP/白名单状态
        const init = await evaluate('(()=>{ const cb = document.querySelector(".roster-enabled input[type=checkbox]"); const par = document.querySelector(".roster-parallel input"); const cr = cb.getBoundingClientRect(); const pr = par.getBoundingClientRect(); return { theme: document.documentElement.getAttribute("data-theme"), acpChip: document.getElementById("ov-acp").textContent, wlChip: document.getElementById("ov-whitelist").textContent, optgroups: [...document.querySelectorAll(".roster-provider optgroup")].map(g => g.label), toggleW: Math.round(cr.width), toggleH: Math.round(cr.height), centerDelta: Math.abs((cr.top + cr.height / 2) - (pr.top + pr.height / 2)) }; })()');
        assert.equal(init.theme, 'dark');
        assert.equal(init.toggleW, 40, '启用开关应保持 40px 宽胶囊，不被 min-height 撑圆');
        assert.equal(init.toggleH, 22, '启用开关应保持 22px 高胶囊，不被 min-height 撑圆');
        assert.ok(init.centerDelta <= 1, `启用开关应与并发输入框垂直居中对齐，实际偏差 ${init.centerDelta}px`);
        assert.match(init.acpChip, /Antigravity \(ACP\)/);
        assert.match(init.acpChip, /cursor/);
        assert.match(init.wlChip, /未同步/);
        assert.deepEqual(init.optgroups, ['ACP 模型提供方', '标准 LLM 提供方', '外部 ACP 子智能体通道']);

        // 2. 一键同步白名单
        await evaluate('document.getElementById("ov-sync").click()');
        await waitFor('document.getElementById("ov-whitelist").textContent.includes("已同步")');
        assert.equal(synced, true);

        // 3. 点击「＋ 添加 ACP 力工」默认选中 Antigravity ACP + 首选模型
        await evaluate('document.getElementById("add-acp").click()');
        await waitFor('document.querySelectorAll(".contractor").length === 2');
        const acpCard = await evaluate('(()=>{const c=document.querySelectorAll(".contractor")[1];return {cls:c.className, provider:c.querySelector(".roster-provider select").value, model:c.querySelector(".roster-model select").value, route:c.querySelector(".contractor-route").textContent};})()');
        assert.match(acpCard.cls, /contractor-acp/);
        assert.equal(acpCard.provider, 'antigravity-acp');
        assert.equal(acpCard.model, 'gemini-4-neon');
        assert.match(acpCard.route, /ACP 模型/);

        // 4. 再添加一个力工并切到外部 ACP 通道 cursor
        await evaluate('document.getElementById("add").click()');
        await waitFor('document.querySelectorAll(".contractor").length === 3');
        await evaluate('(()=>{const c=document.querySelectorAll(".contractor")[2]; const n=c.querySelector(".roster-name input"); n.value="力工-Cursor"; n.dispatchEvent(new Event("input",{bubbles:true})); const p=c.querySelector(".roster-provider select"); p.value="__subagent__:cursor"; p.dispatchEvent(new Event("change",{bubbles:true}));})()');
        const extCard = await evaluate('(()=>{const c=document.querySelectorAll(".contractor")[2]; return { modelDisabled: c.querySelector(".roster-model select").disabled, effortDisabled: c.querySelector(".roster-effort select").disabled, route: c.querySelector(".contractor-route").textContent };})()');
        assert.equal(extCard.modelDisabled, true);
        assert.equal(extCard.effortDisabled, true);
        assert.match(extCard.route, /外部 ACP/);
        assert.match(extCard.route, /cursor/);

        // 5. 保存名册并核对提交载荷
        await evaluate('document.getElementById("save").click()');
        await waitFor('document.getElementById("roster-status").textContent.includes("已保存")');
        assert.equal(saves.length, 1);
        assert.equal(saves[0].length, 3);
        assert.equal(saves[0][1].provider, 'antigravity-acp');
        assert.equal(saves[0][1].model, 'gemini-4-neon');
        assert.equal(Object.hasOwn(saves[0][1], 'subagentProvider'), false);
        assert.equal(saves[0][2].subagentProvider, 'cursor');
        assert.equal(saves[0][2].provider, '');
        assert.equal(saves[0][2].model, '');
        assert.deepEqual(errors, []);
    }
    finally {
        if (call && socket?.readyState === WebSocket.OPEN) await call('Browser.close').catch(() => {});
        socket?.close();
        if (browser.exitCode === null) browser.kill();
        server.closeAllConnections();
        await new Promise(resolve => server.close(resolve));
        try { fs.rmSync(profile, { recursive: true, force: true }); } catch {}
    }
});
