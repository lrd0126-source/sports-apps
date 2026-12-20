import { db, secrets } from '@appdeploy/sdk';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { Buffer } from 'node:buffer';

type Obj = Record<string, unknown>;
type Journal = { revision: number; payload: string };
type Owner = { userId: string; ownerHash: string };
type Progress = { sha: string; ownerHash: string; count: number; time: number };
type Config = { email: string; ownerHash: string; token: string };

const TARGET = 'https://api.github.com/repos/lrd0126-source/sports-apps/contents/liftlog/backup/workouts.json';
const TABLE = 'github_backup_progress';
const OWNER_TABLE = 'github_backup_owner';
const NAMES: Record<string, string> = {
  "bench": "바벨 벤치프레스",
  "inclineBench": "인클라인 바벨 벤치프레스",
  "dbBench": "덤벨 벤치프레스",
  "inclineDbPress": "인클라인 덤벨 프레스",
  "dip": "딥스",
  "cableFly": "케이블 플라이",
  "machineDecline": "디클라인 머신 벤치프레스",
  "machineBench": "머신 벤치프레스 (체스트프레스)",
  "pecDeck": "버터플라이 (펙덱 플라이)",
  "pushup": "푸시업",
  "cgBench": "클로즈그립 벤치프레스",
  "machineIncline": "머신 인클라인 벤치프레스",
  "deadlift": "컨벤셔널 데드리프트",
  "sumoDeadlift": "스모 데드리프트",
  "rackPull": "랙 풀 (무릎 높이 데드)",
  "row": "바벨 로우",
  "pullup": "풀업 (턱걸이)",
  "chinup": "친업",
  "latpulldown": "랫풀다운",
  "cableRow": "시티드 케이블 로우",
  "dbRow": "원암 덤벨 로우",
  "squat": "바벨 백스쿼트",
  "frontSquat": "프론트 스쿼트",
  "rdl": "루마니안 데드리프트",
  "legPress": "레그프레스 (허벅지 타깃)",
  "legPressGlute": "레그프레스 (둔근 타깃)",
  "legPressWide": "레그프레스 (내전근 타깃·와이드)",
  "legPressSingle": "싱글 레그프레스 (한 다리씩)",
  "legPressCalf": "레그프레스 카프 레이즈",
  "legCurl": "레그컬",
  "legExt": "레그 익스텐션",
  "lunge": "덤벨 런지",
  "hipThrust": "바벨 힙쓰러스트",
  "calfRaise": "카프 레이즈",
  "ohp": "오버헤드 프레스",
  "machineShoulderPress": "머신 숄더프레스",
  "machineLateral": "머신 레터럴 레이즈",
  "dbShoulderPress": "덤벨 숄더프레스",
  "lateralRaise": "사이드 레터럴 레이즈",
  "rearDelt": "리어 델트 플라이",
  "facePull": "페이스풀",
  "bbCurl": "바벨 컬",
  "dbCurl": "덤벨 컬",
  "hammerCurl": "해머 컬",
  "pushdown": "트라이셉스 푸시다운",
  "skullCrusher": "라잉 트라이셉스 익스텐션",
  "ezCurl": "EZ바 컬",
  "preacherCurl": "프리처 컬",
  "inclineDbCurl": "인클라인 덤벨 컬",
  "concentrationCurl": "컨센트레이션 컬",
  "cableCurl": "케이블 컬",
  "ropePushdown": "로프 푸시다운",
  "overheadExt": "오버헤드 트라이셉스 익스텐션 (덤벨)",
  "kickback": "덤벨 킥백",
  "benchDip": "벤치 딥스",
  "machineDip": "머신 딥스",
  "wristCurl": "리스트 컬 (손목 컬)",
  "plank": "플랭크 (초)",
  "hangingLegRaise": "행잉 레그레이즈",
  "cableCrunch": "케이블 크런치",
  "situp": "윗몸일으키기",
  "abWheel": "앱 롤아웃 (앱 휠·앱 롤러)",
  "abSlider": "앱 슬라이더 롤아웃",
  "sliderTuck": "슬라이더 니턱",
  "cablePress": "스탠딩 케이블 체스트 프레스",
  "kneePush": "무릎 푸시업",
  "widePush": "와이드 푸시업",
  "armPull": "케이블 암 풀다운",
  "oneCableRow": "원암 케이블 로우",
  "snowAngel": "리버스 스노우 엔젤",
  "barBridge": "바벨 글루트 브리지",
  "airSquat": "맨몸 스쿼트",
  "reverseLunge": "리버스 런지",
  "cableSide": "케이블 레터럴 레이즈",
  "cableFront": "케이블 프론트 레이즈",
  "pikePush": "파이크 푸시업",
  "oneCurl": "원암 케이블 컬",
  "diamondPush": "다이아몬드 푸시업",
  "reverseCurl": "바벨 리버스 컬",
  "woodChop": "케이블 우드찹",
  "deadBug": "데드버그",
  "reverseCrunch": "리버스 크런치"
};
const LB = new Set(['cableCurl','cablePress','armPull','oneCableRow','cableSide','cableFront','oneCurl','woodChop','ropePushdown','cableRow','cableFly','facePull','pushdown','cableCrunch']);

function obj(value: unknown): Obj {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid record');
  return value as Obj;
}
function arr(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw new Error('Invalid list');
  return value;
}
function pick(value: unknown, fields: string[]): Obj {
  const source = obj(value), out: Obj = {};
  for (const key of fields) {
    const v = source[key];
    if (v === null || typeof v === 'string' || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))) out[key] = v;
  }
  return out;
}
function id(value: unknown): string {
  if (typeof value !== 'string' || !value || /[<>"'\\]/.test(value)) throw new Error('Invalid identifier');
  return value;
}
function text(value: unknown, fallback: string): string {
  return typeof value === 'string' && !/[<>]/.test(value) && value.length <= 200 ? value : fallback;
}

// Only completed workout records and the custom exercise definitions used by them.
// Never export account IDs, email, login tokens, readiness/pain checks, free-form
// medical information, current drafts, trash, preferences or program progress.
export function workoutSnapshot(payload: string) {
  const state = obj(JSON.parse(gunzipSync(Buffer.from(payload, 'base64'), { maxOutputLength: 8 * 1024 * 1024 }).toString('utf8')));
  const custom = arr(state.custom).map(raw => {
    const item = obj(raw);
    return { ...pick(item, ['muscle','barbell','start']), id: id(item.id), name: text(item.name, '사용자 운동') };
  });
  const used = new Set<string>();
  const names = new Map(custom.map(x => [x.id, x.name]));
  function exercises(value: unknown, completeOnly: boolean, workoutId: string) {
    return arr(value).map((raw, exerciseIndex) => {
      const exercise = obj(raw);
      const ex = id(exercise.ex);
      used.add(ex);
      const exerciseId = typeof exercise.id === 'string' ? id(exercise.id) : workoutId + '-e' + exerciseIndex;
      return {
        ...pick(exercise, ['key','ti','inc','pct','from4']),
        id: exerciseId, ex,
        name: names.get(ex) || NAMES[ex] || ex,
        unit: LB.has(ex) ? 'lb' : 'kg',
        sets: arr(exercise.sets).map((s, setIndex) => ({ s, setIndex })).filter(({s}) => !completeOnly || Boolean(obj(s).done)).map(({s, setIndex}) => {
          const set = obj(s);
          return { ...pick(set, ['w','r','t','amrap','warm','done','pct','doneAt']), id: typeof set.id === 'string' ? id(set.id) : exerciseId + '-s' + setIndex };
        }),
      };
    }).filter(e => e.sets.length > 0);
  }
  const workouts = arr(state.workouts).map(raw => {
    const w = obj(raw);
    if (typeof w.start !== 'number' || !Number.isFinite(w.start)) throw new Error('Invalid workout date');
    const workoutId = id(w.id);
    const results = exercises(w.exercises, true, workoutId);
    return {
      ...pick(w, ['start','end','durationMs','pid','day','rpe']),
      id: workoutId, title: text(w.title, '운동'),
      exercises: results,
      ...(Array.isArray(w.plan) ? { plan: exercises(w.plan, false, workoutId) } : {}),
    };
  }).filter(w => w.exercises.length > 0);
  // Default settings make the record-only file importable by the existing app.
  return { workouts, custom: custom.filter(x => used.has(x.id)), program: null, active: null, restSeconds: 120, barWeight: 20 };
}
async function config(): Promise<Config | null> {
  try {
    const email = (await secrets.readSecret('BACKUP_OWNER_EMAIL')).trim().toLowerCase();
    const token = (await secrets.readSecret('GITHUB_BACKUP_TOKEN')).trim();
    if (!email || !token) return null;
    return { email, token, ownerHash: createHash('sha256').update(email).digest('hex') };
  } catch { return null; }
}
async function readJournal(userId: string) {
  const [row] = await db.get<Journal>('journals', [userId], { consistent: true });
  return row;
}
async function registeredOwner() {
  const [owner] = await db.get<Owner>(OWNER_TABLE, ['active'], { consistent: true });
  return owner;
}
function headers(token: string) {
  return {
    'Authorization': 'Bearer ' + token,
    'Accept': 'application/vnd.github+json',
    'Content-Type': 'application/json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'LiftLog-Backup',
  };
}

async function backup(userId: string, cfg: Config, force = false) {
  const row = await readJournal(userId);
  if (!row?.payload) return { state: 'empty', count: 0 };
  const snapshot = workoutSnapshot(row.payload);
  const content = Buffer.from(JSON.stringify(snapshot) + '\n', 'utf8');
  const sha = createHash('sha1').update('blob ' + content.length + '\0').update(content).digest('hex');
  const count = snapshot.workouts.length;
  const [last] = await db.get<Progress>(TABLE, [userId], { consistent: true });
  if (!force && last?.ownerHash === cfg.ownerHash && last.sha === sha) return { state: 'ok', count, time: last.time };
  const get = await fetch(TARGET + '?ref=main', {
    headers: headers(cfg.token), redirect: 'error', signal: AbortSignal.timeout(6000),
  });
  let existing: string | undefined;
  if (get.ok) {
    const result = obj(await get.json());
    if (typeof result.sha !== 'string') return { state: 'retry', count };
    existing = result.sha;
  } else if (get.status !== 404) {
    return { state: get.status === 401 || get.status === 403 ? 'permission' : 'retry', count };
  }
  if (existing !== sha) {
    // Do not allow an older parallel dictionary snapshot to overwrite a newer journal.
    const latest = await readJournal(userId);
    if (latest?.revision !== row.revision) return { state: 'retry', count };
    const put = await fetch(TARGET, {
      method: 'PUT', headers: headers(cfg.token), redirect: 'error',
      signal: AbortSignal.timeout(7000),
      body: JSON.stringify({
        message: 'LiftLog: 운동 기록 자동 백업 (' + count + '회)',
        content: content.toString('base64'), branch: 'main',
        ...(existing ? { sha: existing } : {}),
        committer: { name: 'LiftLog Backup', email: 'liftlog-backup@users.noreply.github.com' },
      }),
    });
    if (!put.ok) return { state: put.status === 401 || put.status === 403 ? 'permission' : 'retry', count };
  }
  const time = Date.now();
  await db.tx.update(TABLE, [{ id: userId, record: { sha, ownerHash: cfg.ownerHash, count, time } }]);
  return { state: 'ok', count, time };
}

// Called only from an authenticated API route. A login email verified by the SDK
// must match the separately configured secret; callers cannot supply the owner ID.
export async function backupForAccount(userId: string, email: string | undefined, force: boolean) {
  const cfg = await config();
  if (!cfg) {
    console.warn('GitHub backup check: configuration unavailable at runtime');
    return { state: 'disabled' };
  }
  if (!email) {
    console.warn('GitHub backup check: authenticated email unavailable');
    return { state: 'disabled' };
  }
  if (email.trim().toLowerCase() !== cfg.email) {
    console.warn('GitHub backup check: authenticated email does not match configured owner');
    return { state: 'disabled' };
  }
  try {
    let owner = await registeredOwner();
    if (!owner) {
      await db.tx.add(OWNER_TABLE, [{ id: 'active', userId, ownerHash: cfg.ownerHash }]);
      owner = await registeredOwner();
    }
    if (!owner || owner.userId !== userId || owner.ownerHash !== cfg.ownerHash) {
      console.warn('GitHub backup check: registered owner does not match authenticated account');
      return { state: 'disabled' };
    }
    return await backup(userId, cfg, force);
  } catch { return { state: 'retry' }; }
}

// Check the one enrolled owner's journal; no other accounts are read or exported.
export async function retryOwnerBackup() {
  const cfg = await config();
  if (!cfg) return;
  try {
    const owner = await registeredOwner();
    if (owner?.ownerHash === cfg.ownerHash) await backup(owner.userId, cfg);
  } catch { /* next scheduled run retries without affecting the journal */ }
}
