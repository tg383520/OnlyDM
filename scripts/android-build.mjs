// 게이트용 Android 빌드: 환경 준비 후 gradlew assembleDebug 실행. 시스템 환경변수는 건드리지 않는다.
import { spawnSync } from 'node:child_process';
import { existsSync, writeFileSync, readFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const androidDir = join(root, 'android');
const env = { ...process.env };
if (process.platform === 'linux') {   // Fedora 기본 위치
  const home = process.env.HOME;
  if (!env.JAVA_HOME && existsSync('/usr/lib/jvm/java-25-openjdk/bin/javac')) env.JAVA_HOME = '/usr/lib/jvm/java-25-openjdk';
  if (!env.ANDROID_HOME && existsSync(join(home, 'Android', 'Sdk'))) env.ANDROID_HOME = join(home, 'Android', 'Sdk');
}

if (!env.JAVA_HOME) {
  const candidates = [
    join(process.env.ProgramFiles || 'C:/Program Files', 'Android', 'Android Studio', 'jbr'),
  ];
  const found = candidates.find((p) => existsSync(join(p, 'bin', 'java.exe')));
  if (!found) {
    console.error('JAVA_HOME이 없고 Android Studio jbr도 찾지 못했다.');
    process.exit(1);
  }
  env.JAVA_HOME = found;
}

if (!env.ANDROID_HOME) {
  const sdk = join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk');
  if (!existsSync(sdk)) {
    console.error('ANDROID_HOME이 없고 LOCALAPPDATA의 Android/Sdk도 없다.');
    process.exit(1);
  }
  env.ANDROID_HOME = sdk;
}

const sdkDir = env.ANDROID_HOME.split(String.fromCharCode(92)).join('/').replace(/:/g, String.fromCharCode(92) + ':');
const lp = join(androidDir, 'local.properties');
const content = `sdk.dir=${sdkDir}\n`;
if (!existsSync(lp) || readFileSync(lp, 'utf8') !== content) writeFileSync(lp, content);

const gradlew = join(androidDir, process.platform === 'win32' ? 'gradlew.bat' : 'gradlew');
// Node는 셸 없이 .bat를 직접 실행하지 못하므로 cmd.exe에 인자 배열로 넘긴다.
const cmd = process.platform === 'win32' ? [process.env.ComSpec || 'cmd.exe', ['/d', '/c', gradlew, 'testDebugUnitTest', 'assembleDebug', '--console=plain']] : [gradlew, ['testDebugUnitTest', 'assembleDebug', '--console=plain']];
const r = spawnSync(cmd[0], cmd[1], {
  cwd: androidDir,
  env,
  stdio: 'inherit',
  shell: false,
});
if (r.error) {
  console.error(`gradlew 실행 실패: ${r.error.message}`);
  process.exit(1);
}
process.exit(r.status ?? 1);
