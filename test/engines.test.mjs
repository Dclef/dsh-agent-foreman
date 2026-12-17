/**
 * engines.dsh 兼容性回归。
 *
 * 宿主（dsh-app-boot）用 `semver.satisfies(version, range, { includePrerelease: true })`
 * 判定插件能否加载；npm / pnpm / 其它工具用的是默认语义，预发布版本只匹配同一
 * `[major, minor, patch]` 上带预发布比较符的范围。
 *
 * 0.6.0 起范围是宿主指定的 `>=0.2.0-rc.1`：默认语义下只放行 0.2.0 预发布线与正式版，
 * 0.3.0-rc.2 这类预发布要靠宿主的 includePrerelease 才放行。
 * 这里不引入新的运行时依赖：能解析到 semver 就复核，解析不到就锁住范围字符串。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const RANGE = manifest.engines.dsh;

/** 用宿主自带的 semver 实现（如有）复核；取不到时返回 undefined。 */
function optionalSemver() {
    try {
        return createRequire(import.meta.url)('semver');
    }
    catch {
        return undefined;
    }
}

test('engines.dsh 就是宿主指定的 >=0.2.0-rc.1', () => {
    assert.equal(RANGE, '>=0.2.0-rc.1');
});

test('engines.dsh 在宿主 includePrerelease:true 语义下放行 0.2.0-rc.1 及以上（能解析到 semver 时复核）', () => {
    const semver = optionalSemver();
    if (semver === undefined)
        return;
    for (const version of ['0.2.0-rc.1', '0.2.1-rc.2', '0.2.2-rc.1', '0.2.2', '0.3.0-rc.2', '0.3.0'])
        assert.equal(semver.satisfies(version, RANGE, { includePrerelease: true }), true, `${version} 应在宿主语义下兼容`);
    for (const version of ['0.2.0-rc.0', '0.1.9'])
        assert.equal(semver.satisfies(version, RANGE, { includePrerelease: true }), false, `${version} 不该被放行`);
});

test('package.json 与 package-lock.json 的版本、引擎范围一致', () => {
    const lock = JSON.parse(readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8'));
    assert.equal(lock.version, manifest.version);
    assert.equal(lock.packages[''].version, manifest.version);
    assert.equal(lock.packages[''].engines.dsh, manifest.engines.dsh);
});
