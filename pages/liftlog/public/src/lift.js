// Single-owner optional sync. The access key stays in this session only.
const sessionName = 'liftlog.session';
async function call(path, body, secret=sessionStorage.getItem(sessionName)) {
  if (!secret) throw Error('offline');
  const r = await fetch(path,{
    method:body?'POST':'GET',cache:'no-store',redirect:'error',
    headers:{'Authorization':'Bearer '+secret,'Content-Type':'application/json'},
    body:body ? JSON.stringify(body) : undefined
  });
  if (!r.ok || !r.headers.get('content-type')?.includes('application/json')) throw Error('connection');
  return {data:await r.json()};
}
const api = {get:path=>call(path), post:(path,body)=>call(path,body)};
const auth = {
  getUser: async()=>sessionStorage.getItem(sessionName)?{userId:'owner'}:null,
  async signInWithRedirect() {
    const secret = document.getElementById('accessKey').value.trim();
    if(secret.length<32) throw Error('invalid');
    const {data}=await call('/api/journal',null,secret);
    if(!Number.isSafeInteger(data.revision)) throw Error('invalid');
    if(!confirm(data.revision?'서버의 운동 기록을 열까요? 이 기기 전용 기록은 별도로 유지돼요.':'개인 동기화를 시작할까요? 현재 기기의 기록이 비어 있는 계정에 복사될 수 있어요.'))return;
    sessionStorage.setItem(sessionName,secret);
    location.reload();
  },
  async signOut(){sessionStorage.removeItem(sessionName)}
};


{
  // ---------- 아이콘 ----------
  const I = {
    gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
    dumb: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 7v10M3.5 9.5v5M18 7v10M20.5 9.5v5M6 12h12"/></svg>',
    list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3.5" y="4" width="17" height="16" rx="3"/><path d="M8 9h8M8 13h8M8 17h5"/></svg>',
    cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4" stroke-linecap="round"/></svg>',
    chart:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4v16h16"/><path d="M7 15l4-4 3 3 5-6"/></svg>',
    check:
      '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"/></svg>',
  };

  // ---------- 도우미 ----------
  const $ = s => document.querySelector(s);
  const p2 = n => String(n).padStart(2, '0');
  const rid = () =>
    Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-5);
  const fmtW = v => String(Math.round(v * 100) / 100);
  const roundPlate = (w, s = 2.5) => Math.round(w / s) * s;
  const e1 = (w, r) => (r <= 1 ? w : w * (1 + r / 30));
  const esc = s =>
    String(s ?? '').replace(
      /[&<>"']/g,
      c =>
        ({
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#39;',
        })[c]
    );
  const dur = t => {
    t = Math.max(0, Math.floor(t));
    const h = (t / 3600) | 0,
      m = ((t % 3600) / 60) | 0,
      s = t % 60;
    return h ? `${h}:${p2(m)}:${p2(s)}` : `${m}:${p2(s)}`;
  };
  const vol = v =>
    v >= 1000 ? (v / 1000).toFixed(1) + '톤' : Math.round(v) + 'kg';
  const WD = ['일', '월', '화', '수', '목', '금', '토'];
  const dayStr = t => {
    const d = new Date(t);
    return `${d.getMonth() + 1}월 ${d.getDate()}일 (${WD[d.getDay()]})`;
  };
  const monthStr = t => {
    const d = new Date(t);
    return `${d.getFullYear()}년 ${d.getMonth() + 1}월`;
  };
  const weekStart = (t = Date.now()) => {
    const d = new Date(t);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return d.getTime();
  };
  const toast = m => {
    const t = $('#toast');
    t.textContent = m;
    t.classList.add('on');
    clearTimeout(toast.h);
    toast.h = setTimeout(() => t.classList.remove('on'), 2200);
  };

  // ---------- 운동 목록 ----------
  const MUSCLES = ['가슴', '등', '하체', '어깨', '팔', '코어'];
  const LIB = [
    ['bench', '바벨 벤치프레스', 0, 1, 20],
    ['inclineBench', '인클라인 바벨 벤치프레스', 0, 1, 20],
    ['dbBench', '덤벨 벤치프레스', 0, 0, 14],
    ['inclineDbPress', '인클라인 덤벨 프레스', 0, 0, 12],
    ['dip', '딥스', 0, 0, 0],
    ['cableFly', '케이블 플라이', 0, 0, 20],
    ['machineDecline', '디클라인 머신 벤치프레스', 0, 0, 40],
    ['machineBench', '머신 벤치프레스 (체스트프레스)', 0, 0, 30],
    ['pecDeck', '버터플라이 (펙덱 플라이)', 0, 0, 20],
    ['pushup', '푸시업', 0, 0, 0],
    ['cgBench', '클로즈그립 벤치프레스', 0, 1, 20],
    ['machineIncline', '머신 인클라인 벤치프레스', 0, 0, 30],
    ['deadlift', '컨벤셔널 데드리프트', 1, 1, 40],
    ['sumoDeadlift', '스모 데드리프트', 1, 1, 40],
    ['rackPull', '랙 풀 (무릎 높이 데드)', 1, 1, 60],
    ['row', '바벨 로우', 1, 1, 30],
    ['pullup', '풀업 (턱걸이)', 1, 0, 0],
    ['chinup', '친업', 1, 0, 0],
    ['latpulldown', '랫풀다운', 1, 0, 30],
    ['cableRow', '시티드 케이블 로우', 1, 0, 70],
    ['dbRow', '원암 덤벨 로우', 1, 0, 16],
    ['squat', '바벨 백스쿼트', 2, 1, 20],
    ['frontSquat', '프론트 스쿼트', 2, 1, 20],
    ['rdl', '루마니안 데드리프트', 2, 1, 30],
    ['legPress', '레그프레스 (허벅지 타깃)', 2, 0, 60],
    ['legPressGlute', '레그프레스 (둔근 타깃)', 2, 0, 60],
    ['legPressWide', '레그프레스 (내전근 타깃·와이드)', 2, 0, 60],
    ['legPressSingle', '싱글 레그프레스 (한 다리씩)', 2, 0, 30],
    ['legPressCalf', '레그프레스 카프 레이즈', 2, 0, 60],
    ['legCurl', '레그컬', 2, 0, 20],
    ['legExt', '레그 익스텐션', 2, 0, 20],
    ['lunge', '덤벨 런지', 2, 0, 10],
    ['hipThrust', '바벨 힙쓰러스트', 2, 1, 40],
    ['calfRaise', '카프 레이즈', 2, 0, 30],
    ['ohp', '오버헤드 프레스', 3, 1, 20],
    ['machineShoulderPress', '머신 숄더프레스', 3, 0, 20],
    ['machineLateral', '머신 레터럴 레이즈', 3, 0, 10],
    ['dbShoulderPress', '덤벨 숄더프레스', 3, 0, 10],
    ['lateralRaise', '사이드 레터럴 레이즈', 3, 0, 6],
    ['rearDelt', '리어 델트 플라이', 3, 0, 6],
    ['facePull', '페이스풀', 3, 0, 30],
    ['bbCurl', '바벨 컬', 4, 1, 20],
    ['dbCurl', '덤벨 컬', 4, 0, 8],
    ['hammerCurl', '해머 컬', 4, 0, 8],
    ['pushdown', '트라이셉스 푸시다운', 4, 0, 40],
    ['skullCrusher', '라잉 트라이셉스 익스텐션', 4, 0, 15],
    ['ezCurl', 'EZ바 컬', 4, 1, 15],
    ['preacherCurl', '프리처 컬', 4, 0, 15],
    ['inclineDbCurl', '인클라인 덤벨 컬', 4, 0, 6],
    ['concentrationCurl', '컨센트레이션 컬', 4, 0, 8],
    ['cableCurl', '케이블 컬', 4, 0, 30],
    ['ropePushdown', '로프 푸시다운', 4, 0, 30],
    ['overheadExt', '오버헤드 트라이셉스 익스텐션 (덤벨)', 4, 0, 12],
    ['kickback', '덤벨 킥백', 4, 0, 6],
    ['benchDip', '벤치 딥스', 4, 0, 0],
    ['machineDip', '머신 딥스', 4, 0, 40],
    ['wristCurl', '리스트 컬 (손목 컬)', 4, 0, 8],
    ['plank', '플랭크 (초)', 5, 0, 0],
    ['hangingLegRaise', '행잉 레그레이즈', 5, 0, 0],
    ['cableCrunch', '케이블 크런치', 5, 0, 60],
    ['situp', '윗몸일으키기', 5, 0, 0],
    ['abWheel', '앱 롤아웃 (앱 휠·앱 롤러)', 5, 0, 0],
    ['abSlider', '앱 슬라이더 롤아웃', 5, 0, 0],
    ['sliderTuck', '슬라이더 니턱', 5, 0, 0],
    ["cablePress","스탠딩 케이블 체스트 프레스",0,0,0],
    ["kneePush","무릎 푸시업",0,0,0],
    ["widePush","와이드 푸시업",0,0,0],
    ["armPull","케이블 암 풀다운",1,0,0],
    ["oneCableRow","원암 케이블 로우",1,0,0],
    ["snowAngel","리버스 스노우 엔젤",1,0,0],
    ["barBridge","바벨 글루트 브리지",2,1,0],
    ["airSquat","맨몸 스쿼트",2,0,0],
    ["reverseLunge","리버스 런지",2,0,0],
    ["cableSide","케이블 레터럴 레이즈",3,0,0],
    ["cableFront","케이블 프론트 레이즈",3,0,0],
    ["pikePush","파이크 푸시업",3,0,0],
    ["oneCurl","원암 케이블 컬",4,0,0],
    ["diamondPush","다이아몬드 푸시업",4,0,0],
    ["reverseCurl","바벨 리버스 컬",4,1,0],
    ["woodChop","케이블 우드찹",5,0,0],
    ["deadBug","데드버그",5,0,0],
    ["reverseCrunch","리버스 크런치",5,0,0],
  ].map(([id, name, m, b, start]) => ({
    id,
    name,
    muscle: MUSCLES[m],
    barbell: !!b,
    start,
  }));

  // ---------- 프로그램 ----------
  const T = (ex, n, reps, inc = 0, o = {}) => ({
    ex,
    key: o.key || ex,
    inc,
    sets: Array.from({ length: n }, (_, i) => ({
      reps,
      amrap: !!o.amrap && i === n - 1,
    })),
  });
  const IN = (key, label, value) => ({ key, label, value });
  const PROGRAMS = [
    {
      id: '5x5',
      name: '5×5 초급 근력',
      tagline: '주 3회, 바벨 기본기를 가장 빠르게',
      level: '초급',
      goal: '근력',
      dpw: 3,
      about:
        'A와 B 두 가지 운동을 번갈아 합니다. 5세트 5회를 모두 성공하면 다음 번에 무게가 자동으로 올라가고(데드리프트 +5kg, 나머지 +2.5kg), 같은 무게에서 3번 실패하면 10% 내려서 다시 올라갑니다.',
      days: [
        {
          name: 'A',
          ex: [
            T('squat', 5, 5, 2.5),
            T('bench', 5, 5, 2.5),
            T('row', 5, 5, 2.5),
          ],
        },
        {
          name: 'B',
          ex: [
            T('squat', 5, 5, 2.5),
            T('ohp', 5, 5, 2.5),
            T('deadlift', 1, 5, 5),
          ],
        },
      ],
      inputs: [
        IN('squat', '스쿼트', 40),
        IN('bench', '벤치프레스', 30),
        IN('row', '바벨 로우', 30),
        IN('ohp', '오버헤드 프레스', 20),
        IN('deadlift', '데드리프트', 50),
      ],
    },
    {
      id: 'gzclp',
      name: 'GZCLP',
      tagline: 'T1·T2·T3 단계로 근력과 근육을 같이',
      level: '초급~중급',
      goal: '근력 + 근비대',
      dpw: 4,
      about:
        'T1(고중량 5×3, 마지막 세트는 최대 반복), T2(중량 3×10), T3(보조 3×15+)로 나눠 진행합니다. 목표 횟수를 모두 채우면 다음 번에 자동 증량(하체 +5kg, 상체 +2.5kg), 3번 연속 실패하면 10% 내립니다. 원본의 단계 전환(6×2, 10×1)은 단순화했습니다.',
      days: [
        {
          name: 'Day 1 · 스쿼트',
          ex: [
            T('squat', 5, 3, 5, { key: 'squat.t1', amrap: 1 }),
            T('bench', 3, 10, 2.5, { key: 'bench.t2' }),
            T('latpulldown', 3, 15, 0, { amrap: 1 }),
          ],
        },
        {
          name: 'Day 2 · 오버헤드',
          ex: [
            T('ohp', 5, 3, 2.5, { key: 'ohp.t1', amrap: 1 }),
            T('deadlift', 3, 10, 5, { key: 'deadlift.t2' }),
            T('dbRow', 3, 15, 0, { amrap: 1 }),
          ],
        },
        {
          name: 'Day 3 · 벤치',
          ex: [
            T('bench', 5, 3, 2.5, { key: 'bench.t1', amrap: 1 }),
            T('squat', 3, 10, 5, { key: 'squat.t2' }),
            T('latpulldown', 3, 15, 0, { amrap: 1 }),
          ],
        },
        {
          name: 'Day 4 · 데드리프트',
          ex: [
            T('deadlift', 5, 3, 5, { key: 'deadlift.t1', amrap: 1 }),
            T('ohp', 3, 10, 2.5, { key: 'ohp.t2' }),
            T('dbRow', 3, 15, 0, { amrap: 1 }),
          ],
        },
      ],
      inputs: [
        IN('squat.t1', '스쿼트 T1 (5×3)', 60),
        IN('bench.t1', '벤치 T1 (5×3)', 45),
        IN('ohp.t1', '오버헤드 T1 (5×3)', 30),
        IN('deadlift.t1', '데드리프트 T1 (5×3)', 70),
        IN('squat.t2', '스쿼트 T2 (3×10)', 40),
        IN('bench.t2', '벤치 T2 (3×10)', 30),
        IN('ohp.t2', '오버헤드 T2 (3×10)', 20),
        IN('deadlift.t2', '데드리프트 T2 (3×10)', 50),
        IN('latpulldown', '랫풀다운 T3', 30),
        IN('dbRow', '덤벨 로우 T3', 14),
      ],
    },
    (() => {
      const weeks = [
        [
          [0.65, 5],
          [0.75, 5],
          [0.85, 5, 1],
        ],
        [
          [0.7, 3],
          [0.8, 3],
          [0.9, 3, 1],
        ],
        [
          [0.75, 5],
          [0.85, 3],
          [0.95, 1, 1],
        ],
        [
          [0.4, 5],
          [0.5, 5],
          [0.6, 5],
        ],
      ];
      const lifts = [
        ['ohp', '오버헤드 프레스', 'latpulldown'],
        ['deadlift', '데드리프트', 'hangingLegRaise'],
        ['bench', '벤치프레스', 'dbRow'],
        ['squat', '스쿼트', 'legCurl'],
      ];
      const days = [];
      weeks.forEach((sc, w) =>
        lifts.forEach(([l, n, acc]) => {
          const ex = [
            {
              ex: l,
              key: l,
              inc: 0,
              sets: sc.map(([p, r, a]) => ({ reps: r, pct: p, amrap: !!a })),
            },
          ];
          if (w < 3)
            ex.push({
              ex: l,
              key: l,
              inc: 0,
              sets: Array.from({ length: 5 }, () => ({
                reps: 10,
                pct: 0.5,
                amrap: false,
              })),
            });
          ex.push(T(acc, 5, 10, 0, { key: 'acc.' + acc }));
          days.push({
            name: `${w === 3 ? '디로드' : w + 1 + '주차'} · ${n}`,
            ex,
          });
        })
      );
      return {
        id: '531bbb',
        name: '5/3/1 BBB',
        tagline: '4주 사이클, 꾸준히 오래 가는 중급 루틴',
        level: '중급',
        goal: '근력 + 근비대',
        dpw: 4,
        tm: true,
        about:
          '트레이닝 맥스(TM)의 퍼센트로 메인 세트(마지막은 최대 반복)를 하고, 50%로 5×10 볼륨(Boring But Big)을 채웁니다. 3주 + 디로드 1주가 한 사이클이며, 사이클이 끝나면 TM이 상체 +2.5kg, 하체 +5kg 자동으로 오릅니다.',
        days,
        cycle: { ohp: 2.5, bench: 2.5, squat: 5, deadlift: 5 },
        inputs: [
          IN('squat', '스쿼트 TM', 90),
          IN('bench', '벤치프레스 TM', 65),
          IN('deadlift', '데드리프트 TM', 110),
          IN('ohp', '오버헤드 프레스 TM', 40),
        ],
      };
    })(),
    (() => {
      const PS = (ex, key, arr) => ({
        ex,
        key,
        inc: 0,
        sets: arr.map(([p, r, a, g]) => ({
          reps: r,
          pct: p,
          amrap: !!a,
          prog: !!g,
        })),
      });
      const heavy = [
        [0.75, 5],
        [0.85, 3],
        [0.95, 1, 1, 1],
        [0.85, 3],
        [0.75, 5, 1],
      ];
      const heavyB = [
        [0.75, 5],
        [0.85, 3],
        [0.95, 1, 1, 1],
        [0.85, 5],
        [0.75, 5, 1],
      ];
      const volB = [
        [0.65, 8],
        [0.75, 6],
        [0.85, 4],
        [0.8, 5],
        [0.7, 7, 1],
      ];
      const t2 = (b, first) => [
        [b, first],
        [b + 0.1, 5],
        [b + 0.2, 5],
        [b + 0.2, 7],
      ];
      return {
        id: 'nsuns4',
        name: 'nSuns 5/3/1 (주 4일)',
        tagline: '레딧에서 가장 유명한 고볼륨 중급 파워빌딩',
        level: '중급',
        goal: '근력 + 근비대',
        dpw: 4,
        tm: true,
        about:
          '원본(T1 9세트·T2 8세트)을 줄인 버전으로, 하루에 메인 운동(T1) 5세트 + 보조 메인(T2) 4세트를 TM의 퍼센트로 합니다. 매주 95% 세트(1+)의 최대 반복 수로 TM이 자동으로 오릅니다: 0~1회 그대로, 2~3회 +2.5kg, 4~5회 상체 +2.5kg·하체 +5kg, 6회 이상 상체 +5kg·하체 +7.5kg. 벤치 TM이 오르면 오버헤드 TM도 절반만큼 따라 오릅니다. 보조 운동은 운동 중에 자유롭게 바꿔도 돼요.',
        linked: { bench: 'ohp' },
        days: [
          {
            name: 'Day 1 · 벤치 (볼륨)',
            ex: [
              PS('bench', 'bench', volB),
              PS('ohp', 'ohp', t2(0.5, 6)),
              T('latpulldown', 3, 10),
              T('machineShoulderPress', 3, 12),
              T('cableRow', 3, 12),
              T('situp', 3, 15),
            ],
          },
          {
            name: 'Day 2 · 스쿼트',
            ex: [
              PS('squat', 'squat', heavy),
              PS('sumoDeadlift', 'deadlift', t2(0.5, 5)),
              T('legCurl', 3, 10),
              T('hangingLegRaise', 3, 10),
              T('legExt', 3, 12),
            ],
          },
          {
            name: 'Day 3 · 벤치 (고중량)',
            ex: [
              PS('bench', 'bench', heavyB),
              T('machineIncline', 4, 10, 2.5),
              T('row', 3, 10, 0, { key: 'acc.row' }),
              T('pushdown', 3, 12),
              T('hammerCurl', 3, 12),
              T('abWheel', 3, 10),
            ],
          },
          {
            name: 'Day 4 · 데드리프트',
            ex: [
              PS('deadlift', 'deadlift', heavy),
              PS('frontSquat', 'squat', t2(0.35, 5)),
              T('legPress', 3, 10),
              T('bbCurl', 3, 10),
              T('cableCrunch', 3, 15),
            ],
          },
        ],
        inputs: [
          IN('bench', '벤치프레스 TM', 70),
          IN('squat', '스쿼트 TM', 90),
          IN('deadlift', '데드리프트 TM', 110),
          IN('ohp', '오버헤드 프레스 TM', 45),
          IN('machineIncline', '머신 인클라인 프레스 (4×10)', 30),
        ],
      };
    })(),
    {
      id: 'ppl6',
      name: 'PPL 주 6일',
      tagline: '밀기·당기기·하체, 근비대 중심 분할',
      level: '중급',
      goal: '근비대',
      dpw: 6,
      about:
        'Push / Pull / Legs를 A·B 두 버전으로 일주일에 두 번씩 돕니다. 메인 운동은 목표 횟수를 다 채우면 자동 증량되고, 보조 운동은 지난번에 쓴 무게를 이어서 보여줍니다.',
      days: [
        {
          name: 'Push A',
          ex: [
            T('bench', 4, 8, 2.5),
            T('ohp', 3, 10, 2.5, { key: 'ohp.a' }),
            T('inclineDbPress', 3, 10),
            T('machineShoulderPress', 3, 12),
            T('pushdown', 3, 12),
          ],
        },
        {
          name: 'Pull A',
          ex: [
            T('row', 4, 8, 2.5),
            T('latpulldown', 3, 10, 2.5),
            T('facePull', 3, 15),
            T('dbCurl', 3, 12),
          ],
        },
        {
          name: 'Legs A',
          ex: [
            T('squat', 4, 8, 2.5),
            T('rdl', 3, 10, 2.5),
            T('legPress', 3, 12, 5),
            T('legCurl', 3, 12),
            T('calfRaise', 4, 15),
          ],
        },
        {
          name: 'Push B',
          ex: [
            T('ohp', 4, 8, 2.5),
            T('inclineBench', 3, 10, 2.5),
            T('cableFly', 3, 12),
            T('machineShoulderPress', 3, 12),
            T('skullCrusher', 3, 12),
          ],
        },
        {
          name: 'Pull B',
          ex: [
            T('deadlift', 3, 5, 5),
            T('pullup', 3, 8),
            T('cableRow', 3, 12, 2.5),
            T('rearDelt', 3, 15),
            T('hammerCurl', 3, 12),
          ],
        },
        {
          name: 'Legs B',
          ex: [
            T('squat', 3, 10, 2.5, { key: 'squat.b' }),
            T('hipThrust', 3, 10, 5),
            T('lunge', 3, 12),
            T('legExt', 3, 15),
            T('calfRaise', 4, 15),
          ],
        },
      ],
      inputs: [
        IN('bench', '벤치프레스 (4×8)', 40),
        IN('ohp', '오버헤드 프레스 (4×8)', 25),
        IN('row', '바벨 로우 (4×8)', 40),
        IN('squat', '스쿼트 (4×8)', 50),
        IN('deadlift', '데드리프트 (3×5)', 60),
      ],
    },
  ];
  const findProg = id => PROGRAMS.find(p => p.id === id);
  const scheme = sets => {
    const f = sets[0];
    if (!f) return '';
    const same = sets.every(s => s.reps === f.reps && s.pct === f.pct);
    const plus = sets[sets.length - 1].amrap ? '+' : '';
    if (same)
      return (
        `${sets.length}×${f.reps}${plus}` +
        (f.pct ? ` @${Math.round(f.pct * 100)}%` : '')
      );
    return sets
      .map(
        s =>
          `${s.pct ? Math.round(s.pct * 100) + '%' : ''}×${s.reps}${s.amrap ? '+' : ''}`
      )
      .join(', ');
  };

  // ---------- 상태 ----------
  let S = {
    workouts: [],
    program: null,
    active: null,
    custom: [],
    restSeconds: 120,
    barWeight: 20,
  };
  const ui = { tab: 0, menu: null, statEx: '', wkOpen: false, swap: null };
  let rest = null;

  const allEx = () => LIB.concat(S.custom);
  const exInfo = id =>
    allEx().find(e => e.id === id) || {
      id,
      name: id,
      muscle: '코어',
      barbell: false,
      start: 10,
    };
  const workSets = e => e.sets.filter(s => !s.warm);
  const ARM = {
    bbCurl: '이두',
    oneCurl: '이두',
    diamondPush: '삼두',
    reverseCurl: '전완',
    dbCurl: '이두',
    hammerCurl: '이두',
    ezCurl: '이두',
    preacherCurl: '이두',
    inclineDbCurl: '이두',
    concentrationCurl: '이두',
    cableCurl: '이두',
    pushdown: '삼두',
    skullCrusher: '삼두',
    ropePushdown: '삼두',
    overheadExt: '삼두',
    kickback: '삼두',
    benchDip: '삼두',
    machineDip: '삼두',
    wristCurl: '전완',
  };
  const TARGET = {
    bbCurl: '이두',
    cablePress: '케이블 · 가슴',
    kneePush: '맨몸 · 가슴',
    widePush: '맨몸 · 가슴',
    armPull: '케이블 · 광배',
    oneCableRow: '케이블 · 등 중앙',
    snowAngel: '맨몸 · 등 상부',
    barBridge: '바벨 · 둔근',
    airSquat: '맨몸 · 허벅지',
    reverseLunge: '맨몸 · 둔근·허벅지',
    cableSide: '케이블 · 측면 어깨',
    cableFront: '케이블 · 전면 어깨',
    pikePush: '맨몸 · 전면 어깨',
    oneCurl: '케이블 · 이두',
    diamondPush: '맨몸 · 삼두',
    reverseCurl: '바벨 · 전완',
    woodChop: '케이블 · 복사근',
    deadBug: '맨몸 · 복부',
    reverseCrunch: '맨몸 · 복부',
    dbCurl: '이두',
    hammerCurl: '이두·전완 (상완요골근)',
    ezCurl: '이두 (손목 부담 적음)',
    preacherCurl: '이두 아래쪽',
    inclineDbCurl: '이두 장두 (바깥쪽)',
    concentrationCurl: '이두 (최고점 수축)',
    cableCurl: '이두',
    pushdown: '삼두',
    ropePushdown: '삼두 바깥쪽 (외측두)',
    skullCrusher: '삼두 장두',
    overheadExt: '삼두 장두 (안쪽)',
    kickback: '삼두 (최고점 수축)',
    benchDip: '삼두·가슴 아래',
    machineDip: '삼두·가슴 아래',
    wristCurl: '전완 (팔뚝)',
    cgBench: '삼두·가슴',
    dip: '가슴 아래·삼두',
    bench: '가슴·삼두',
    inclineBench: '가슴 위쪽',
    dbBench: '가슴',
    inclineDbPress: '가슴 위쪽',
    cableFly: '가슴 안쪽',
    pushup: '가슴·삼두',
    ohp: '전면 어깨·삼두',
    dbShoulderPress: '전면·측면 어깨',
    machineShoulderPress: '전면·측면 어깨',
    lateralRaise: '측면 어깨',
    machineLateral: '측면 어깨',
    rearDelt: '후면 어깨',
    facePull: '후면 어깨·등 상부',
    latpulldown: '광배 (등 바깥)',
    pullup: '광배·이두',
    chinup: '광배·이두',
    row: '광배·등 중앙',
    dbRow: '광배',
    cableRow: '등 중앙·광배',
    hangingLegRaise: '아랫배',
    cableCrunch: '윗배',
    situp: '윗배',
    plank: '복부 전체',
    abWheel: '복부 전체',
    abSlider: '복부 전체',
    sliderTuck: '아랫배',
    squat: '대퇴사두·둔근',
    frontSquat: '대퇴사두',
    rdl: '햄스트링·둔근',
    legPress: '대퇴사두 (앞 허벅지)',
    legPressGlute: '둔근·햄스트링',
    legPressWide: '내전근 (안쪽 허벅지)·둔근',
    legPressSingle: '대퇴사두·둔근 (좌우 균형)',
    legPressCalf: '종아리',
    machineBench: '가슴 전체·삼두',
    pecDeck: '가슴 안쪽',
    machineDecline: '가슴 아래쪽',
    machineIncline: '가슴 위쪽',
    legCurl: '햄스트링 (뒤 허벅지)',
    legExt: '대퇴사두 (앞 허벅지)',
    lunge: '둔근·대퇴사두',
    hipThrust: '둔근',
    calfRaise: '종아리',
    deadlift: '등·둔근·햄스트링',
    sumoDeadlift: '둔근·내전근·등',
    rackPull: '등 상부·둔근',
  };
  const LB = new Set([
    'cableCurl',
    'cablePress',
    'armPull',
    'oneCableRow',
    'cableSide',
    'cableFront',
    'oneCurl',
    'woodChop',
    'ropePushdown',
    'cableRow',
    'cableFly',
    'facePull',
    'pushdown',
    'cableCrunch',
  ]);
  const unit = id => (LB.has(id) ? 'lb' : 'kg');
  const toKg = (w, id) => (LB.has(id) ? w * 0.4536 : w);
  const wVol = w => {
    let t = 0;
    for (const e of w.exercises)
      for (const s of e.sets) if (s.done && !s.warm) t += toKg(s.w, e.ex) * s.r;
    return t;
  };
  const wSets = w => {
    let n = 0;
    for (const e of w.exercises)
      for (const s of e.sets) if (s.done && !s.warm) n++;
    return n;
  };
  function lastSets(id, occ = 0) {
    for (const w of S.workouts) {
      const m = w.exercises.filter(e => e.ex === id);
      if (m.length) return workSets(m[occ] || m[0]);
    }
    return [];
  }
  const lastWeight = id => {
    const l = lastSets(id);
    return l.length ? Math.max(...l.map(s => s.w)) : exInfo(id).start;
  };
  function bestE1(id) {
    let b = 0;
    for (const w of S.workouts)
      for (const e of w.exercises)
        if (e.ex === id)
          for (const s of e.sets)
            if (s.done && !s.warm && s.r > 0 && s.w > 0)
              b = Math.max(b, e1(s.w, s.r));
    return b || null;
  }
  const plateStep = () => (S.minPlate || 1.25) * 2; // 양쪽에 하나씩 끼우므로 가장 작은 원판 ×2
  const stepFor = id => (exInfo(id).barbell ? plateStep() : 2.5);
  const started = w => !!w && w.exercises.some(e => e.sets.some(x => x.done));
  function elapsed(w) {
    if(w.durationMs!=null && w.end)return w.durationMs;
    const now=w.end || w.pausedAt || Date.now();
    return Math.max(0,now-(w.segmentStart||w.start)-(w.pausedMs||0))+(w.carried||0);
  }
  const clockText=w=>started(w)?(w.pausedAt?'정지 · ':'')+dur(elapsed(w)/1000):'시작 전';
  function pauseSession(w){
    if(!w||!started(w))return;
    if(w.pausedAt){
      w.pausedMs=(w.pausedMs||0)+Date.now()-w.pausedAt;
      delete w.pausedAt;
    }else{w.pausedAt=Date.now();stopRest()}
    saveState();renderWk();render();
  }
  const dayStart = () => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  };
  function timeSum(from) {
    let t = 0;
    for (const w of S.workouts)
      if (w.start >= from && w.end) t += elapsed(w);
    const a = S.active;
    if(a&&started(a)&&a.start>=from)t+=Math.max(0,elapsed(a)-(a.carried||0));
    return t / 1000;
  }
  const hm = t => {
    t = Math.max(0, Math.floor(t / 60));
    const h = (t / 60) | 0,
      m = t % 60;
    return h ? `${h}시간 ${m}분` : `${m}분`;
  };
  const curProg = () => S.program && findProg(S.program.pid);
  const nextDay = () => {
    const p = curProg();
    return p ? S.program.pos % p.days.length : 0;
  };
  const summary = e => {
    const ws = workSets(e);
    if (!ws.length) return '';
    const f = ws[0],
      top = Math.max(...ws.map(s => s.w));
    const plus = ws[ws.length - 1].amrap ? '+' : '';
    return ws.every(s => s.r === f.r && s.w === f.w)
      ? `${ws.length}×${f.r}${plus} · ${fmtW(top)}${unit(e.ex)}`
      : `${ws.length}세트 · 최고 ${fmtW(top)}${unit(e.ex)}`;
  };

  function dayEx(p, idx) {
    const sw = {};
    return p.days[idx].ex.map((te, i) => {
      const x = sw[idx + ':' + i];
      return x
        ? {
            ex: x,
            key: x,
            inc: 0,
            ti: i,
            sets: te.sets.map(s => ({ reps: s.reps, amrap: false })),
          }
        : { ...te, ti: i };
    });
  }
  function buildWorkout(i) {
    const p = curProg();
    if (!p) return null;
    const idx = i % p.days.length,
      d = p.days[idx];
    return {
      id: rid(),
      title: `${p.name} · ${d.name}`,
      pid: p.id,
      day: idx,
      start: Date.now(),
      end: null,
      exercises: dayEx(p, idx).map(te => {
        const base = S.program.weights[te.key] ?? lastWeight(te.ex);
        return {
          id: rid(),
          ti: te.ti,
          ex: te.ex,
          key: te.key,
          inc: te.inc,
          pct: te.sets.some(s => s.pct),
          sets: te.sets.map(ts => ({
            id: rid(),
            w: ts.pct
              ? roundPlate(base * ts.pct, stepFor(te.ex))
              : exInfo(te.ex).barbell
                ? roundPlate(base, stepFor(te.ex))
                : base,
            r:
              ts.reps +
              (base === 0 && S.program.reps ? S.program.reps[te.key] || 0 : 0),
            t:
              ts.reps +
              (base === 0 && S.program.reps ? S.program.reps[te.key] || 0 : 0),
            amrap: ts.amrap,
            prog: !!ts.prog,
            warm: false,
            done: false,
          })),
        };
      }),
    };
  }

  let progMsg = [],
    accUp = 0;
  // 직접 추가한 운동(프로그램 밖)도 다 채우면 다음엔 한 단계 올림
  function freeNext(w) {
    S.nextByEx = S.nextByEx || {};
    for (const e of w.exercises) {
      if (e.key || e.pct) continue;
      const ws = workSets(e),
        dn = ws.filter(x => x.done);
      if (!dn.length) continue;
      const used = Math.max(...dn.map(x => x.w));
      if (used <= 0) continue;
      const ok = dn.length === ws.length && dn.every(x => x.r >= x.t);
      S.nextByEx[e.ex] = ok ? nextW(e.ex, used) : used;
      if (ok) accUp++;
    }
  }
  const DB = new Set([
    'inclineDbCurl',
    'concentrationCurl',
    'overheadExt',
    'kickback',
    'wristCurl',
    'dbBench',
    'inclineDbPress',
    'dbRow',
    'dbShoulderPress',
    'lateralRaise',
    'rearDelt',
    'dbCurl',
    'hammerCurl',
    'lunge',
  ]);
  // 실제 기구 무게 칸 (사진 기준: 30까지 5씩, 그 뒤 7.5씩)
  const CABLE = [
    10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 115, 130, 145, 160, 175, 190, 205,
    220, 235, 250,
  ]; // 케이블 스택 (사진 기준, lb)
  const KGSTACK = [
    5, 10, 15, 20, 25, 30, 37.5, 45, 52.5, 60, 67.5, 75, 82.5, 90, 97.5, 105,
    112.5, 120,
  ]; // 30까지 5씩, 그 뒤 7.5씩 (사진 기준)
  const STACK = { machineBench: KGSTACK, latpulldown: KGSTACK };
  for (const id of LB) STACK[id] = CABLE;
  const nextW = (id, w) => {
    const st = STACK[id];
    if (!st) return w + accInc(id);
    const n = st.find(x => x > w + 1e-6);
    return n == null ? w : n;
  };
  const accInc = id =>
    exInfo(id).barbell ? plateStep() : LB.has(id) ? 10 : DB.has(id) ? 2 : 5;
  function applyProgression(w) {
    progMsg = [];
    accUp = 0;
    const s = S.program,
      p = curProg();
    if (!s || !p || w.pid !== s.pid || w.day == null || !wSets(w)) return;
    const done = new Set();
    // nSuns식: 1+ 세트의 반복 수로 TM 증량
    for (const e of w.exercises) {
      if (!e.key || !e.pct) continue;
      const ps = e.sets.find(x => x.prog && x.done);
      if (!ps) continue;
      const lower = e.key === 'squat' || e.key === 'deadlift',
        r = ps.r;
      const inc =
        r <= 1
          ? 0
          : r <= 3
            ? 2.5
            : r <= 5
              ? lower
                ? 5
                : 2.5
              : lower
                ? 7.5
                : 5;
      s.weights[e.key] = (s.weights[e.key] || 0) + inc;
      const lk = p.linked && p.linked[e.key];
      if (lk && inc > 0) s.weights[lk] = (s.weights[lk] || 0) + inc / 2;
      if (inc) progMsg.push(`${exInfo(e.ex).name} TM +${fmtW(inc)}kg`);
    }
    for (const e of w.exercises) {
      if (!e.key || e.pct || done.has(e.key)) continue;
      const ws = workSets(e),
        dn = ws.filter(x => x.done);
      if (!dn.length) continue;
      done.add(e.key);
      const used = Math.max(...dn.map(x => x.w)),
        ok = dn.length === ws.length && dn.every(x => x.r >= x.t);
      if (e.inc > 0) {
        const st = stepFor(e.ex),
          inc = exInfo(e.ex).barbell
            ? Math.max(e.inc, st)
            : LB.has(e.ex)
              ? Math.max(e.inc, 10)
              : e.inc;
        if (ok) {
          s.weights[e.key] = STACK[e.ex] ? nextW(e.ex, used) : used + inc;
          s.fails[e.key] = 0;
        } else {
          const f = (s.fails[e.key] || 0) + 1;
          if (f >= 3) {
            s.weights[e.key] = roundPlate(used * 0.9, st);
            s.fails[e.key] = 0;
          } else {
            s.weights[e.key] = used;
            s.fails[e.key] = f;
          }
        }
      } else if (used > 0) {
        s.weights[e.key] = ok ? nextW(e.ex, used) : used;
        if (ok) accUp++;
      } else {
        s.weights[e.key] = 0;
        if (ok) {
          s.reps = s.reps || {};
          s.reps[e.key] = Math.min(10, (s.reps[e.key] || 0) + 1);
          accUp++;
        }
      }
    }
    if (w.day === p.days.length - 1 && p.cycle)
      for (const k in p.cycle) s.weights[k] = (s.weights[k] || 0) + p.cycle[k];
    s.pos = w.day + 1;
    s.done = (s.done || 0) + 1;
  }

  const guest = 'liftlog.guest.v2';
  let key = guest,
    user = null,
    rev = 0,
    working = false,
    timer,
    ready = false,
    blocked = false;
  let cloud = 'local',
    status = '이 기기에 저장',
    last = '',
    pending = false;
  function inform(message) {
    status = message;
    document
      .querySelectorAll('.syncState')
      .forEach(el => (el.textContent = message));
  }
  function valid(d) {
    const ok = value => { if(!value) throw Error('invalid backup'); };
    const id = value => typeof value === 'string' && value.length>0 && value.length<=256;
    const weight = value => Number.isFinite(value) && value>=0 && value<=10000;
    ok(d && Array.isArray(d.workouts) && Array.isArray(d.custom));
    if(d.program) {
      const p=d.program;
      ok(findProg(p.pid) && p.weights && typeof p.weights==='object' && !Array.isArray(p.weights));
      ok(Object.values(p.weights).every(weight));
      ok(Number.isSafeInteger(p.pos) && p.pos>=0);
      p.fails ??= {};
      p.done ??= 0;
    }
    if(d.trash!=null) ok(Array.isArray(d.trash) && d.trash.every(t=>Number.isFinite(t?.removed)));
    d.restSeconds ??= 120;
    d.barWeight ??= 20;
    ok(Number.isFinite(d.restSeconds) && d.restSeconds>=5 && weight(d.barWeight));
    for(const item of d.custom) ok(id(item?.id) && typeof item.name==='string' && item.name.trim());
    if(d.active && !d.active.revising && d.workouts.some(w=>w?.id===d.active.id))throw Error('duplicate active workout');
    const unique=new Map();
    for(const w of d.workouts){
      ok(id(w?.id));
      const existing=unique.get(w.id);
      if(existing) ok(JSON.stringify(existing)===JSON.stringify(w));
      else unique.set(w.id,w);
    }
    d.workouts=[...unique.values()].sort((a,b)=>b.start-a.start);
    for(const w of [...d.workouts,...(d.active?[d.active]:[]),...(d.trash||[]).map(t=>t.workout)]){
      ok(id(w?.id) && Number.isFinite(w.start) && Number.isFinite(new Date(w.start).getTime()));
      ok(Array.isArray(w.exercises) && (w.plan==null || Array.isArray(w.plan)));
      for(const e of [...w.exercises,...(w.plan||[])]){
        ok(id(e?.ex) && Array.isArray(e.sets));
        for(const set of e.sets){
          ok(weight(set?.w) && Number.isSafeInteger(set.r) && set.r>=0 && set.r<=9999);
          ok(set.done==null || typeof set.done==='boolean');
        }
      }
    }
    return d;
  }
  function parse(raw) {
    return valid(
      JSON.parse(raw, (k, v) => {
        if (
          ['__proto__', 'prototype', 'constructor'].includes(k) ||
          (typeof v === 'string' &&
            (/[<>]/.test(v) ||
              (/^(id|pid|ex|key)$/.test(k) && /["'\\]/.test(v))))
        )
          throw Error();
        return v;
      })
    );
  }
  let diskVersion=null, stale=false;
  function staleTab(){
    stale=true;
    blocked=true;
    localOK=false;
    inform('다른 탭에서 변경됨 · 파일로 백업 후 새로고침하세요');
    toast('다른 탭의 기록을 보호하려고 저장을 멈췄어요');
  }
  function writeCache(value){
    if(stale || localStorage.getItem(key)!==diskVersion) {
      staleTab();
      return false;
    }
    localStorage.setItem(key,value);
    diskVersion=value;
    return true;
  }
  function cache(){
    try{
      if(!writeCache(JSON.stringify({data:S,rev,pending,baseline:pending?baseline:undefined}))) return false;
      if(!localOK && !user)inform('이 기기에 저장');
      localOK=true;return true;
    }catch{
      if(localOK)toast('저장 공간 부족 · 설정에서 파일로 백업하세요');
      localOK=false;inform('저장 공간 부족 · 파일로 백업하세요');return false;
    }
  }
  function lsSave() {
    if (!ready || stale) return;
    if(S.trash)S.trash=recentTrash();
    const now = JSON.stringify(S);
    if (now === last) {
      if(!localOK)cache();
      return;
    }
    last = now;
    pending = !!user;
    cache();
    if (user && !blocked && !stale) {
      inform(localOK?'동기화 대기 중':'기기 저장 실패 · 동기화 대기 중');
      clearTimeout(timer);
      timer = setTimeout(sync, 650);
    }
  }
  function saveState() {
    lsSave();
  }
  function saveWorkout() {
    lsSave();
  }
  function del() {
    queueMicrotask(lsSave);
  }
  async function pack(raw) {
    const stream = new Blob([raw])
      .stream()
      .pipeThrough(new CompressionStream('gzip'));
    const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
    let out = '';
    for (let i = 0; i < bytes.length; i += 8192)
      out += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(out);
  }
  async function unpack(s) {
    const stream = new Blob([Uint8Array.from(atob(s), c => c.charCodeAt(0))])
      .stream()
      .pipeThrough(new DecompressionStream('gzip'));
    return parse(await new Response(stream).text());
  }
  let baseline=null, conflict=null, lastSync=0, localOK=true;
  function snapshots(){
    try{return JSON.parse(localStorage.getItem(key+'.snapshots')||'[]')}catch{return []}
  }
  function checkpoint(reason,source=S){
    try{
      const entries=snapshots();
      if(JSON.stringify(entries[0]?.data)===JSON.stringify(source))return;
      const data={...source,trash:recentTrash(source)};
      entries.unshift({time:Date.now(),reason,data});
      localStorage.setItem(key+'.snapshots',JSON.stringify(entries.slice(0,3)));
    }catch{toast('기기 공간 부족 · 자동 백업 실패')}
  }
  function backupSheet(){
    const items=snapshots();
    sheet('<div class="phead"><h2>기기 자동 백업</h2><button data-a="close">닫기</button></div><p class="mute small">이 브라우저에 최근 3개를 보관해요. 파일로 저장하면 다른 기기에서도 사용할 수 있어요.</p>'+
      (items.map((b,i)=>`<div class="card"><b>${esc(b.reason)} · ${b.data.workouts.length}회</b><p class="mute small">${stamp(b.time)}</p><div class="row"><button class="btn" data-a="getSnapshot" data-i="${i}">파일 저장</button><button class="btn" data-a="recoverSnapshot" data-i="${i}">복원</button></div></div>`).join('')||'<p>아직 자동 백업이 없어요.</p>'));
  }
  function recoverSnapshot(i){
    if(S.active||blocked){toast('진행 중인 운동이나 동기화 충돌을 먼저 정리하세요');return}
    const item=snapshots()[i];if(!item)return;
    ask('백업으로 되돌릴까요?',stamp(item.time)+'의 기록과 진도, 설정으로 교체해요. 현재 상태도 백업합니다.'+(user?' 계정에도 반영돼요.':''),[['복원',()=>{
      checkpoint('복원 전');S=clone(item.data);S.trash=recentTrash();saveState();render();toast('백업을 복원했어요')
    }]]);
  }
  function mergeData(base,local,remote,choice){
    const issues=[];
    const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    function choose(b,l,r,label){
      if(same(l,r)||same(r,b))return l;
      if(same(l,b))return r;
      issues.push(label);
      return choice==='remote'?r:l;
    }
    const index=d=>{
      const map=new Map();
      for(const t of recentTrash(d))map.set(t.workout.id,t);
      for(const w of d.workouts)map.set(w.id,{workout:w});
      return map;
    };
    const b=index(base),l=index(local),r=index(remote);
    const data={workouts:[],trash:[]};
    for(const id of new Set([...b.keys(),...l.keys(),...r.keys()])){
      const w=(l.get(id)||r.get(id)||b.get(id)).workout;
      const item=choose(b.get(id),l.get(id),r.get(id),dayStr(w.start)+' '+w.title);
      if(item?.removed)data.trash.push(item);
      else if(item)data.workouts.push(item.workout);
    }
    data.workouts.sort((a,b)=>b.start-a.start);
    for(const k of new Set([...Object.keys(base),...Object.keys(local),...Object.keys(remote)])){
      if(['workouts','trash','custom'].includes(k))continue;
      const pick=choose(base[k],local[k],remote[k],k==='program'?'프로그램 진도':k==='active'?'진행 중인 운동':'설정');
      if(pick!==undefined)data[k]=pick;
    }
    data.custom=[...new Map([...remote.custom,...local.custom].map(x=>[x.id,x])).values()];
    if(data.active && !data.active.revising && data.workouts.some(w=>w.id===data.active.id))data.active=null;
    return {data,issues};
  }
  function applyRemote(remote,revision,choice){
    const merged=pending?mergeData(baseline||{workouts:[],custom:[]},S,remote,choice):{data:remote,issues:[]};
    if(merged.issues.length&&!choice){
      conflict={remote,revision,issues:merged.issues};blocked=true;
      inform('동기화 충돌 · 설정에서 확인');return;
    }
    checkpoint('동기화 전');
    if(choice)checkpoint('동기화 전 계정',remote);
    S=clone(merged.data);S.trash=recentTrash();baseline=clone(remote);rev=revision;
    last=JSON.stringify(S);pending=last!==JSON.stringify(remote);
    conflict=null;blocked=false;cache();render();
    inform(pending?'병합 완료 · 동기화 대기 중':'계정에 저장됨');
    if(pending)setTimeout(sync,350);
  }
  function resolveSync(){
    if(stale){toast('다른 탭의 변경을 불러오려면 새로고침하세요');return}
    if(!conflict){blocked=false;closeSheet();sync();return}
    if(ui.wkOpen){toast('운동 화면을 먼저 내려 주세요');return}
    const c=conflict;
    ask('겹치는 변경 선택',c.issues.slice(0,3).join(', ')+' · 충돌한 부분만 선택한 쪽으로 맞춰요. 나머지 기록은 합치고 양쪽을 기기에 백업해요.',[
      ['이 기기 변경 유지',()=>applyRemote(c.remote,c.revision,'local')],
      ['계정 변경 유지',()=>applyRemote(c.remote,c.revision,'remote'),'soft']
    ]);
  }
  let githubStatus = 'GitHub 백업 확인 중', githubBusy = false;
  let githubKey = null, githubTry = 0, githubDisabled = false;
  function githubInform(message) {
    githubStatus = message;
    document.querySelectorAll('.githubState').forEach(el => el.textContent = message);
  }
  async function githubBackup(force = false) {
    if (stale || !user || !ready || blocked || pending || githubBusy || (githubDisabled && !force)) return;
    const fingerprint = JSON.stringify([S.workouts, S.custom]);
    const now = Date.now();
    if (!force && (githubKey === fingerprint || (githubTry && now - githubTry < 30000 && githubKey === null))) return;
    githubBusy = true;
    githubTry = now;
    githubInform('GitHub 백업 확인 중');
    try {
      const {data} = await api.post('/api/github-backup', {force});
      if (data.state === 'ok') {
        githubKey = fingerprint;
        githubInform('GitHub 백업 완료 · ' + data.count + '회 · ' + stamp(data.time));
      } else if (data.state === 'empty') {
        githubKey = fingerprint;
        githubInform('아직 백업할 계정 운동 기록이 없어요');
      } else if(data.state==='size') {
        githubDisabled=true;githubInform('백업 용량 초과 · 파일로 저장하세요');
      } else if (data.state === 'disabled') {
        githubDisabled = true;
        githubInform('GitHub 백업이 꺼져 있어요');
      } else {
        githubKey = null;
        githubInform(data.state === 'permission' ? 'GitHub 권한 또는 토큰 만료 확인 필요' : 'GitHub 백업 대기 · 자동 재시도 예정');
      }
    } catch {
      githubKey = null;
      githubInform('GitHub 백업 대기 · 자동 재시도 예정');
    } finally {
      githubBusy = false;
    }
  }
  async function sync(){
    if(!user||working||blocked||!ready||stale)return;
    working=true;
    try{
      let pull=!pending;
      if(pending){
        const raw=last;
        const {data}=await api.post('/api/journal',{revision:rev,payload:await pack(raw)});
        if(data.saved){
          rev=data.revision;baseline=JSON.parse(raw);pending=last!==raw;cache();
          if(pending)setTimeout(sync,300);
        }else if(data.reason==='format'){
          blocked=true;inform('기록 형식을 확인하세요 · 파일 백업 필요');return;
        }else if(data.reason==='size'){
          blocked=true;inform('계정 용량 초과 · 파일로 백업하세요');return;
        }else pull=true;
      }
      if(pull){
        const {data}=await api.get('/api/journal');
        if(data.revision<rev){
          blocked=true;inform('서버 기록이 더 오래됐어요 · 기기 백업 후 확인하세요');return;
        }
        if(data.revision>rev){
          const remote=await unpack(data.payload);
          if(stale)return;
          if(ui.wkOpen||$('#sheet').classList.contains('open')){
            inform('화면을 닫은 뒤 동기화 예정');return;
          }
          applyRemote(remote,data.revision);
          if(blocked)return;
        }
      }
      if(stale)return;
      lastSync=Date.now();
      inform(pending?'동기화 대기 중':'계정 동기화 완료 · '+stamp(lastSync));
      if (!pending) void githubBackup();
    }catch{inform(localOK?'기기에 저장 · 동기화 재시도 예정':'저장 실패 · 파일로 백업하세요')}
    finally{working=false}
  }
  function download(source=S) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(source)], { type: 'application/json' })
    );
    link.download =
      'LiftLog-' + localDate(Date.now()) + '.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  }
  function preview(raw) {
    try {
      const incoming = parse(raw);
      if(S.active){toast('진행 중인 운동을 먼저 마쳐 주세요');return}
      const seen=new Set(S.workouts.map(w=>w.id));
      const extra=incoming.workouts.filter(w=>!seen.has(w.id));
      const merge=!!(S.workouts.length||S.program||recentTrash().length);
      if(merge&&!extra.length){toast('추가할 운동 기록이 없어요');return}
      const d=merge?{...S,trash:recentTrash().filter(t=>!extra.some(w=>w.id===t.workout.id)),workouts:[...S.workouts,...extra].sort((a,b)=>b.start-a.start),custom:[...S.custom,...incoming.custom.filter(c=>!S.custom.some(o=>o.id===c.id))]}:incoming;
      const before=JSON.stringify(S);
      ask(
        '운동 기록 가져오기',
        d.workouts.length +
          '회 · ' +
          (d.program ? findProg(d.program.pid).name : '자유 운동') +
          ' / ' +
          d.workouts.reduce(
            (a, w) =>
              a +
              w.exercises.reduce(
                (b, e) => b + e.sets.filter(s => s.done).length,
                0
              ),
            0
          ) +
          '세트 (복원 후 합계). '+(merge?'새 기록 '+extra.length+'회만 추가하고 현재 설정과 프로그램을 유지해요.':'백업에 저장된 프로그램과 설정도 불러와요.')+(user?' 로그인한 계정과 동기화해요.':' 이 브라우저에 저장해요.'),
        [
          [
            '가져오기',
            () => {
              if(before!==JSON.stringify(S)){toast('기록이 변경됐어요. 다시 선택하세요');return}
              const old = S;
              try {
                // Save a rolling backup before import.
                checkpoint('가져오기 전');
                if(!writeCache(JSON.stringify({data:d,rev,pending:!!user,baseline:user?baseline:undefined})))return;
                S = d;
                ui.tab = 0;
                render();
                lsSave();
                closeSheet();
                toast('운동 기록을 가져왔어요');
              } catch {
                S = old;
                last=before;
                cache();
                render();
                toast('백업 형식과 저장 공간을 확인하세요');
              }
            },
          ],
        ]
      );
    } catch {
      toast('리프트로그 JSON 백업을 확인하세요');
    }
  }
  function importSheet() {
    sheet(
      '<div class="phead"><h2>기록 가져오기</h2><button data-a="close">닫기</button></div><p class="mute">리프트로그 설정에서 복사한 JSON을 붙여 넣거나 백업 파일을 선택하세요.</p><input id="restoreFile" type="file" accept=".json,application/json" style="width:100%;padding:16px 0"><textarea id="restoreText" placeholder="JSON 붙여넣기" style="width:100%;height:125px;padding:14px;border-radius:12px;background:var(--card2);color:white"></textarea><button class="btn pri" data-a="review">기록 확인</button>'
    );
    $('#restoreFile').onchange = async e => {
      const file = e.target.files[0];
      if(!file)return;
      try {
        if(file.size>12000000)throw Error();
        preview(await file.text());
      }catch{toast('파일을 읽지 못했어요. 12MB 이하 JSON을 선택하세요')}
      finally{e.target.value=''}
    };
  }
  async function boot() {
    try {
      user = await auth.getUser();
    } catch {}
    if (user) {
      key = 'liftlog.user.' + user.userId;
      cloud = 'cloud';
    }
    diskVersion=localStorage.getItem(key);
    const cached=JSON.parse(diskVersion??'null');
    if(diskVersion!==null && (!cached || !Array.isArray(cached.data?.workouts) || !Array.isArray(cached.data?.custom)))throw Error('invalid cache');
    window.addEventListener('storage',event=>{
      if(event.key!==key && event.key!==null)return;
      if(localStorage.getItem(key)===diskVersion)return;
      if(!ui.wkOpen && !working && !pending && !$('#sheet').classList.contains('open') && localOK) {
        location.reload();
      } else staleTab();
    });
    if (cached) {
      S = cached.data;
      rev = cached.rev ?? 0;
      pending = cached.pending;
    }
    baseline=cached?.baseline||(!pending?clone(S):{workouts:[],custom:[]});
    last=JSON.stringify(S);
    if(user){
      inform('계정 확인 중');
      try {
        const { data } = await api.get('/api/journal');
        if(data.revision<rev){blocked=true;inform('서버 기록이 더 오래됐어요 · 기기 백업 후 확인하세요')}
        else if(data.revision&&!pending){
          const remote=await unpack(data.payload);
          if(cached&&data.revision>rev)checkpoint('계정 불러오기 전');
          S=remote;baseline=clone(S);rev=data.revision;
          last=JSON.stringify(S);cache();
        }else if(!data.revision&&!cached&&localStorage.getItem(guest)){
          const g = JSON.parse(localStorage.getItem(guest)).data;
          if (g.workouts.length || g.program || g.active) {
            S = g;
            pending = true;
            last = JSON.stringify(S);
            cache();
          }
        }
        if(!blocked)inform(pending ? '동기화 대기 중' : '계정 연결됨');
      } catch {
        inform('동기화 대기 중');
      }
    }
    ready=true;
    migrate();
    if(S.trash?.length){S.trash=recentTrash();lsSave()}
    render();
    if(!user && localStorage.getItem('liftlog.user.owner')){
      inform('기기 전용 기록 · 동기화 기록은 설정에서 다시 연결하세요');
      render();
    }
    if (S.active && location.hash === '#workout') openWk();
    if(user){
      window.addEventListener('online',sync);
      document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()});
      if(pending)sync();
      else void githubBackup();
      setInterval(() => {
        if (!document.hidden) sync();
      }, 20000);
    }
    if(location.hash==='#import'){
      history.replaceState(null,'',location.pathname+location.search);
      ui.tab=2;render();importSheet();
    }else if (!S.minPlate) setTimeout(()=>{if(!ui.wkOpen&&!$('#sheet').classList.contains('open'))askPlate()},300);
    window.addEventListener('hashchange',()=>{
      if(location.hash==='#import'&&!ui.wkOpen){history.replaceState(null,'',location.pathname+location.search);ui.tab=2;render();importSheet()}
    });
  }
  // ---------- 화면: 탭 ----------
  const TABS = [
    ['운동', 'dumb'],
    ['프로그램', 'list'],
    ['기록', 'cal'],
    ['통계', 'chart'],
  ];
  function render() {
    $('#tabs').innerHTML = TABS.map(
      ([n, ic], i) =>
        `<button class="${ui.tab === i ? 'on' : ''}" data-a="tab" data-i="${i}">${I[ic]}${n}</button>`
    ).join('');
    $('#title').textContent=ui.tab===0?'LIFTLOG':TABS[ui.tab][0];
    $('#title').classList.toggle('brand',ui.tab===0);
    $('#gear').innerHTML = I.gear;
    $('#view').innerHTML = [vToday, vPrograms, vHistory, vStats][ui.tab]();
    if (ui.tab === 3)
      requestAnimationFrame(() => {
        drawChart();
        drawCombo();
      });
  }

  function plateMark(){
    return `<svg class="plateMark" viewBox="0 0 230 200" aria-hidden="true">
    <defs>
      <linearGradient id="edge" x2="0" y2="1"><stop stop-color="#919091"/><stop offset=".12" stop-color="#37373a"/><stop offset=".32" stop-color="#101115"/><stop offset=".65" stop-color="#444448"/><stop offset=".92" stop-color="#131316"/></linearGradient>
      <linearGradient id="face" x2=".8" y2="1"><stop stop-color="#626367"/><stop offset=".33" stop-color="#333538"/><stop offset="1" stop-color="#111214"/></linearGradient>
      <linearGradient id="steel" x2="0" y2="1"><stop stop-color="#616569"/><stop offset=".25" stop-color="#faf9ee"/><stop offset=".41" stop-color="#96999c"/><stop offset=".7" stop-color="#434349"/><stop offset="1" stop-color="#c1c1bd"/></linearGradient>
    </defs>
    <g transform="rotate(-27 120 100)">
      <rect x="4" y="93" width="126" height="14" fill="url(#steel)"/>
      ${[72,95,118].map(x=>`<g transform="translate(${x} 100)">
        <path d="M0 -87H19A52 87 0 0 1 19 87H0A52 87 0 0 1 0 -87" fill="url(#edge)" stroke="#141415" stroke-width="1.6"/>
        <ellipse cx="19" rx="52" ry="87" fill="url(#face)" stroke="#78797a"/>
      </g>`).join('')}
      <g transform="translate(137 100) scale(.598 1)">
        <circle r="80" fill="none" stroke="#17181a" stroke-width="4"/>
        <circle r="55" fill="#191a1c" stroke="#555558" stroke-width="2"/>
        <circle r="47" fill="url(#face)" stroke="#0b0c0d" stroke-width="5"/>
        <circle r="30" fill="url(#steel)" stroke="#111" stroke-width="6"/>
        <text y="-60" text-anchor="middle" fill="#e9e6dd" font-weight="900" font-size="16" letter-spacing="2">LIFT</text>
        <text y="72" text-anchor="middle" fill="#e9e6dd" font-weight="900" font-size="15" letter-spacing="2">LOG</text>
        <path d="M-63 -19Q-70 0 -63 19M63 -19Q70 0 63 19" stroke="#ff692c" stroke-width="5" fill="none"/>
      </g>
      <path d="M137 85H211V115H137A9 15 0 0 1 137 85" fill="url(#steel)"/>
      <ellipse cx="211" cy="100" rx="9" ry="15" fill="#202125" stroke="#cacaca" stroke-width="2"/>
      <ellipse cx="211" cy="100" rx="5" ry="10" fill="#fa6327"/>
    </g></svg>`;
  }
  function vToday() {
    let h = '';
    if (S.active)
      h += `<div class="card row" style="box-shadow:inset 0 0 0 1.5px var(--acc)"><div class="sp"><div class="kick">진행 중</div><div class="h">${esc(S.active.title)}</div><div class="mute small num" data-clock>${clockText(S.active)}</div></div><button class="btn" style="width:auto;padding:12px 14px;color:var(--bad);background:transparent" data-a="wkCancel">취소</button><button class="btn pri" style="width:auto;padding:12px 18px" data-a="resume">이어하기</button></div>`;
    const ws = weekStart(),
      thisWeek = S.workouts.filter(w => w.start >= ws);
    const p=curProg(),i=p?nextDay():0,pv=p?buildWorkout(i):null;
    const date=new Date();
    const days=['월','화','수','목','금','토','일'].map((n,j)=>{
      const t=ws+j*864e5,done=thisWeek.some(w=>w.start>=t&&w.start<t+864e5);
      return `<div class="${t===dayStart()?'current':''}"><span>${n}</span><b class="${done?'trained':''}" aria-label="${new Date(t).getDate()}일 ${done?'운동 완료':''}">${done?I.check:new Date(t).getDate()}</b></div>`;
    }).join('');
    const hero=`<section class="feature">
      ${plateMark()}
      <div class="eyebrow">${p?'DAY '+String(i+1).padStart(2,'0')+'  /  '+String(p.days.length).padStart(2,'0'):'LIFTLOG'}</div>
      <h2>${p?esc(p.days[i].name.replace(/^Day\s*\d+\s*·\s*/i,'')):'오늘의 운동'}</h2>
      <div class="subline">${p?esc(p.name):'내게 맞는 루틴을 골라보세요'}</div>
      ${p?'<button class="go" data-a="startDay" data-i="'+i+'">운동 시작':'<button class="go" data-a="tab" data-i="1">프로그램 둘러보기'}<span aria-hidden="true">→</span></button>
    </section>`;
    const schedule=`<section class="card calbox">
      <div class="row"><strong class="sp">이번 주</strong><span class="small mute">${date.getMonth()+1}월 ${date.getDate()}일</span></div>
      <div class="dates">${days}</div>
      <div class="metrics"><div>운동 횟수<b>${thisWeek.length}회</b></div><div>주간 시간<b data-weektime>${hm(timeSum(ws))}</b></div><div>총 볼륨<b>${vol(thisWeek.reduce((a,w)=>a+wVol(w),0))}</b></div></div>
      <div class="todayTime">오늘 운동시간 <b data-today>${hm(timeSum(dayStart()))}</b></div>
    </section>`;
    const exercises=p?`<section class="card routine">
      <div class="row"><strong class="sp">운동 구성 <em>${pv.exercises.length}</em></strong>
      <select id="otherDay"><option value="">다른 날 하기</option>${p.days.map((d,j)=>`<option value="${j}">${esc(d.name)}</option>`).join('')}</select></div>
      ${pv.exercises.map((e,j)=>`<div class="exercise"><small>${String(j+1).padStart(2,'0')}</small><span>${esc(exInfo(e.ex).name)}</span><b>${summary(e)}</b></div>`).join('')}
      <div class="progressNote">누적 완료 ${S.program.done||0}회 · 주 ${p.dpw}회 · Day ${i+1}/${p.days.length}</div>
    </section>`:`<button class="card intro" data-a="tab" data-i="1"><strong>프로그램 5종 살펴보기 →</strong><p>5×5부터 nSuns까지, 운동 순서와 중량을 자동으로 정해요.</p></button>`;
    return h+`<div class="dashboard"><div>${hero}${home4(pv)}${exercises}</div><div>${schedule}
      <button class="btn freeStart" data-a="startEmpty">+ 빈 운동 시작</button>
      ${!S.program&&!S.workouts.length?'<button class="btn" style="margin-top:10px" data-a="restore">기존 기록 가져오기</button>':''}
      <div class="sync syncState">${status}</div></div></div>`;
  }

  function vPrograms() {
    return PROGRAMS.map(
      p => `<button class="card" style="display:block;width:100%;text-align:left" data-a="prog" data-id="${p.id}">
  <div class="row"><span class="h sp">${esc(p.name)}</span>${S.program && S.program.pid === p.id ? '<span class="pill" style="background:var(--acc);color:#fff">진행 중</span>' : ''}</div>
  <p class="mute" style="margin:4px 0 10px">${esc(p.tagline)}</p><span class="pill">${p.level}</span><span class="pill">${p.goal}</span><span class="pill">주 ${p.dpw}회</span></button>`
    ).join('');
  }

  function sortHistory(){S.workouts.sort((a,b)=>b.start-a.start)}
  const stamp=t=>new Date(t).toLocaleString('ko-KR',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
  const localDate=t=>{const d=new Date(t);return new Date(t-d.getTimezoneOffset()*60000).toISOString().slice(0,10)};
  function recentTrash(d=S){return (d.trash||[]).filter(x=>x.removed>Date.now()-30*DAY)}
  function moveToTrash(rows){
    checkpoint('삭제 전');
    const ids=new Set(rows.map(w=>w.id));
    S.trash=rows.map(w=>({removed:Date.now(),workout:w})).concat(recentTrash().filter(x=>!ids.has(x.workout.id)));
    S.workouts=S.workouts.filter(w=>!ids.has(w.id));
    saveState();render();toast('휴지통으로 옮겼어요');
  }
  function trashSheet(){
    sheet(`<div class="phead"><h2>휴지통</h2><button data-a="close">닫기</button></div>
    <p class="mute small">삭제 후 30일 동안 복구할 수 있어요. 복구해도 프로그램 진도는 유지돼요.</p>`+
    (recentTrash().map(({removed,workout:w})=>`<div class="card"><b>${esc(w.title)}</b><p class="mute small">${dayStr(w.start)} · ${wSets(w)}세트 · ${Math.ceil((removed+30*DAY-Date.now())/DAY)}일 남음</p><button class="btn" data-a="recoverOne" data-id="${esc(w.id)}">복구</button></div>`).join('')||'<p class="empty">휴지통이 비어 있어요.</p>'));
  }
  function recoverOne(id){
    const item=recentTrash().find(x=>x.workout.id===id);
    if(!item||S.workouts.some(w=>w.id===id)){toast('이미 복구했거나 보관 기간이 끝났어요');return}
    checkpoint('복구 전');
    S.trash=recentTrash().filter(x=>x.workout.id!==id);
    S.workouts.push(item.workout);sortHistory();saveState();closeSheet();render();toast('복구했어요');
  }
  const fieldStyle='width:100%;min-width:0;min-height:44px;padding:8px;border:1px solid var(--line);border-radius:10px;background:var(--card2);color:var(--ink);font-size:16px';
  function editHistory(id){
    const w=S.workouts.find(x=>x.id===id);
    if(!w||S.active?.id===id){toast('이어서 하는 운동을 먼저 닫아 주세요');return}
    const sec=Math.floor(elapsed(w)/1000);
    sheet(`<div class="phead"><button data-a="hist" data-id="${esc(id)}">취소</button><h2>기록 수정</h2><button data-a="saveEdit" data-id="${esc(id)}">저장</button></div>
      <p class="mute small">기록과 통계만 수정해요. 현재 진도와 다음 운동 중량은 유지돼요.</p>
      <label>운동 날짜<input style="${fieldStyle}" type="date" id="editDate" max="${localDate(Date.now())}" value="${localDate(w.start)}"></label>
      <p>운동 시간 · 일시정지 제외</p><div class="row">
      ${['시간','분','초'].map((n,i)=>`<label class="sp">${n}<input id="edT${i}" style="${fieldStyle}" inputmode="numeric" value="${[Math.floor(sec/3600),Math.floor(sec/60)%60,sec%60][i]}"></label>`).join('')}</div>
      ${w.exercises.map((e,i)=>`<p class="grp">${esc(exInfo(e.ex).name)}</p>`+e.sets.map((s,j)=>`<div class="row" style="margin-bottom:7px"><span style="width:38px">${s.warm?'W':j+1}</span><input aria-label="중량" style="${fieldStyle};flex:1" id="edW${i}x${j}" inputmode="decimal" value="${Number(s.w)}">${unit(e.ex)}<input aria-label="횟수" style="${fieldStyle};flex:1" id="edR${i}x${j}" inputmode="numeric" value="${Number(s.r)}">회</div>`).join('')).join('')}
      <button class="btn pri" data-a="saveEdit" data-id="${esc(id)}">수정 저장</button>`);
  }
  function saveEdit(id){
    const index=S.workouts.findIndex(x=>x.id===id);
    if(index<0||S.active?.id===id)return;
    const w=clone(S.workouts[index]);
    const read=(selector,max,whole=true)=>{
      const input=$(selector),v=input.value.trim().replace(',','.'),n=Number(v);
      if(!v||!Number.isFinite(n)||n<0||n>max||(whole&&!Number.isInteger(n))){input.focus();throw Error('입력값을 확인하세요 · 0~'+max)}
      return n;
    };
    try{
      const value=$('#editDate').value;
      if(!value||value>localDate(Date.now()))throw Error('운동 날짜를 확인해 주세요');
      const date=new Date(w.start);
      if(value!==localDate(w.start)){
        const [y,m,d]=value.split('-').map(Number);date.setFullYear(y,m-1,d);
        w.start=Math.min(date.getTime(),Date.now());
      }
      w.durationMs=1000*(3600*read('#edT0',999)+60*read('#edT1',59)+read('#edT2',59));
      w.end=w.start+w.durationMs;
      w.exercises.forEach((e,i)=>e.sets.forEach((s,j)=>{
        s.w=read('#edW'+i+'x'+j,9999,false);s.r=read('#edR'+i+'x'+j,999);
        const plan=w.plan?.find(p=>p.id===e.id)?.sets.find(v=>v.id===s.id);
        if(plan){plan.w=s.w;plan.r=s.r}
      }));
      if(localDate(S.workouts[index].start)!==localDate(w.start)){ui.filterDate=null;ui.allDates=true}checkpoint('수정 전');S.workouts[index]=w;sortHistory();saveState();render();histSheet(id);toast('수정했어요');
    }catch(e){toast(e.message)}
  }

function periodDate(t,n){const d=new Date(t);d.setDate(d.getDate()+n);return +d}

function monthAt(n=0){const d=new Date();return +new Date(d.getFullYear(),d.getMonth()+n,1)}

function recordBook(){
  const best=new Map(),records=new Map();
  for(const w of [...S.workouts].sort((a,b)=>a.start-b.start)){
    const list=[];
    for(const id of new Set(w.exercises.map(e=>e.ex))){
      const score=Math.round(sessBest(w,id)*10)/10,old=best.get(id)||0;
      if(score>old){
        if(old>0)list.push({id,score,old});
        best.set(id,score);
      }
    }
    records.set(w.id,list);
  }
  return records;
}

function weekRun(){
  const weeks=new Set(S.workouts.map(w=>weekStart(w.start)));
  let t=weekStart(),n=0;
  if(!weeks.has(t))t=periodDate(t,-7);
  while(weeks.has(t)){n++;t=periodDate(t,-7)}
  return n;
}

function calendarData(n){
  const begin=monthAt(n),end=monthAt(n+1),days=new Map(),records=recordBook();
  let count=0,sets=0,ms=0,pr=0;
  for(const w of S.workouts){
    if(w.start<begin||w.start>=end)continue;
    const key=localDate(w.start);
    if(!days.has(key))days.set(key,[]);
    days.get(key).push(w);
    count++;sets+=wSets(w);ms+=elapsed(w);pr+=records.get(w.id).length;
  }
  return {begin,end,days,count,sets,ms,pr,records};
}

function calendarView(){
  const n=ui.monthOffset||0,{begin,end,days,count,sets,ms,pr,records}=calendarData(n);
  const today=localDate(Date.now());
  const length=new Date(end-1).getDate();
  let grid='<i></i>'.repeat((new Date(begin).getDay()+6)%7);
  for(let i=0;i<length;i++){
    const key=localDate(periodDate(begin,i)),ws=days.get(key)||[],star=ws.some(w=>records.get(w.id).length);
    grid+=`<button class="${key===today?'now ':''}${ws.length?'lifted ':''}${ui.filterDate===key?'selected':''}" data-a="dateFilter" data-date="${key}" aria-pressed="${ui.filterDate===key}" aria-label="${i+1}일 운동 ${ws.length}회${star?' 개인 최고':''}" ${ws.length?'':'disabled'}>${i+1}${star?'<small>★</small>':''}</button>`;
  }
  const passed=n===0?new Date().getDate():length;
  return `<section class="card calendar2"><div class="range2"><button data-a="monthStep" data-dir="-1" aria-label="이전 달">‹</button><button data-a="monthToday">${monthStr(begin)}</button><button data-a="monthStep" data-dir="1" aria-label="다음 달" ${n>=0?'disabled':''}>›</button></div>
  <div class="dateGrid">${['월','화','수','목','금','토','일'].map(s=>`<span>${s}</span>`).join('')}${grid}</div>
  <div class="row key2"><span class="sp">● 운동일　<span style="color:#ffd16b">★ 추정 1RM 경신</span></span><button data-a="monthToday">이번 달</button></div>
  <div class="metrics"><div>운동일<b>${days.size}일</b></div><div>운동 시간<b>${hm(ms/1000)}</b></div><div>본 세트<b>${sets}</b></div></div>
  <div class="todayTime"><span>출석률 ${Math.round(100*days.size/passed)}% · ${passed}일 기준</span><b>현재 ${weekRun()}주 연속</b></div></section>
  <div class="row logHead"><strong class="sp">${ui.filterDate?Number(ui.filterDate.slice(-2))+'일 운동':ui.allDates?'전체 기록':count+'회 운동 · 최고 기록 '+pr+'건'}</strong><button data-a="allDates">${ui.filterDate||ui.allDates?'월간 목록':'전체 기록'}</button></div>`;
}
function regionFor(id){
  const m=exInfo(id).muscle;
  return ARM[id]||(MUSCLES.includes(m)?m:'기타');
}

function areaSummary(first,end){
  const groups=new Map(['가슴','등','어깨','이두','삼두','전완','코어','하체'].map(name=>[name,{name,count:0,last:0,items:new Map()}]));
  for(const w of S.workouts){
    if(w.start>=end)continue;
    for(const e of w.exercises){
      const count=e.sets.filter(s=>s.done&&!s.warm).length;
      if(!count)continue;
      const name=regionFor(e.ex);
      if(!groups.has(name))groups.set(name,{name,count:0,last:0,items:new Map()});
      const g=groups.get(name);g.last=Math.max(g.last,w.start);
      if(w.start<first)continue;
      g.count+=count;g.items.set(e.ex,(g.items.get(e.ex)||0)+count);
    }
  }
  return [...groups.values()];
}

function setGoal(name){return Number(S.areaGoals?.[name])||10}

function tint(g){
  const ratio=g.count/setGoal(g.name);
  return !ratio?'#3c4048':ratio<0.5?'#985137':ratio<1?'#ff8248':'#ffce73';
}

function figure(groups,back){
  const area=(name,d)=>{
    const g=groups.find(x=>x.name===name);
    return `<path data-a="areaInfo" data-area="${name}" fill="${tint(g)}" d="${d}" style="cursor:pointer"><title>${name} ${g.count}세트</title></path>`;
  };
  const half=`
    <path fill="#454950" d="M70 27L62 26L60 35L46 41L70 49Z M25 129L20 136L17 149L22 155L28 143L32 139L33 132Z M45 253L42 265L34 274Q35 279 54 275L56 254Z"/>
    ${area('어깨','M54 41Q36 38 34 63L38 68Q42 55 58 49Z')}
    ${back?area('등','M69 35L55 40L61 50L43 60L47 79L55 96L55 111L69 119Z'):area('가슴','M69 47L57 44Q46 52 43 65L48 75Q61 82 69 74Z')}
    ${back?area('삼두','M34 65L43 60L47 76L40 98L30 96Z'):area('이두','M37 65L43 62L47 77Q44 93 38 97L30 95L32 78Z')}
    ${area('전완','M30 96L40 99L37 112L31 134L24 130L25 109Z')}
    ${back?area('하체','M53 111L69 120L69 144Q50 153 44 138L47 123Z'):area('코어','M48 76L57 80L69 77L69 132L50 116L54 102Z')}
    ${area('하체',back?'M44 140Q51 150 68 146L62 178L57 196L46 194L40 161Z':'M50 117L69 135L63 170L56 194L45 191L40 157L44 132Z')}
    <path fill="#4a4d55" d="M45 193L57 196L57 205L45 204Z"/>
    ${area('하체','M45 205L57 206Q62 222 56 238L54 256L46 255L41 221Z')}
    <path stroke="#141519" opacity=".6" fill="none" d="${back?'M59 51L68 74L57 90 M51 146L56 181':'M57 80L58 119 M59 91H69 M59 102H69 M59 113H69 M48 132L54 167L48 188'}"/>`;
  return `<div><svg viewBox="0 0 140 282" aria-label="${back?'후면':'전면'} 주 운동 부위" stroke="#191a1d" stroke-width="1.35" stroke-linejoin="round"><g>${half}</g><g transform="translate(140 0) scale(-1 1)">${half}</g><path fill="#626770" d="M57 17Q56 3 70 3Q84 3 83 17L81 26L75 34H65L59 26Z"/></svg><small>${back?'후면':'전면'}</small></div>`;
}

function heatSpan(){
  const start=periodDate(weekStart(),7*(ui.heatWeek||0));
  return {start,end:periodDate(start,7)};
}

function heatView(){
  const {start,end}=heatSpan(),groups=areaSummary(start,end);
  const total=groups.reduce((a,g)=>a+g.count,0);
  return `<section class="card heat2">
  <div class="range2"><button data-a="weekStep" data-dir="-1" aria-label="이전 주">‹</button><button data-a="weekHome">${dayStr(start).split(' (')[0]} – ${dayStr(end-1).split(' (')[0]}</button><button data-a="weekStep" data-dir="1" aria-label="다음 주" ${ui.heatWeek?'':'disabled'}>›</button></div>
  <div class="row"><h3 class="sp">본 세트 ${total}개</h3><button class="link2" data-a="weekHome">이번 주</button></div>
  <div class="anatomy">${figure(groups,false)}${figure(groups,true)}</div>
  <div class="legend2">${['미실시','50% 미만','50~99%','목표 달성'].map((n,i)=>`<span><i style="background:${['#3c4048','#985137','#ff8248','#ffce73'][i]}"></i>${n}</span>`).join('')}</div>
  <div class="areaList">${groups.map(g=>`<button data-a="areaInfo" data-area="${g.name}"><span class="row"><b class="sp">${g.name}</b><span>${g.count} / ${setGoal(g.name)}</span></span><i><i style="width:${Math.min(100,100*g.count/setGoal(g.name))}%;background:${tint(g)}"></i></i></button>`).join('')}</div>
  <p class="small mute">부위를 눌러 종목과 주간 목표를 확인하세요. 준비 세트는 제외하고 앱의 주 분류 한 곳에만 집계해요. 기본 10세트는 표시용 예시예요.</p></section>`;
}

function areaInfo(name){
  const {start,end}=heatSpan(),g=areaSummary(start,end).find(x=>x.name===name);
  if(!g)return;
  sheet(`<div class="phead"><h2>${name} · ${g.count}세트</h2><button data-a="close">닫기</button></div>
  <p class="mute small">해당 주까지 마지막 운동 · ${g.last?localDate(g.last):'기록 없음'}</p>
  ${[...g.items].map(([id,n])=>`<div class="list-line"><span>${esc(exInfo(id).name)}</span><b>${n}세트</b></div>`).join('')||'<p>이번 기간에 완료한 세트가 없어요.</p>'}
  <label class="field">주간 목표 세트<input id="weeklyGoal" type="number" inputmode="numeric" min="1" max="999" value="${setGoal(name)}"></label>
  <button class="btn pri" data-a="saveGoal" data-area="${name}">목표 저장</button>`);
}
  function vHistory() {
    const tools='<div class="row" style="margin-bottom:14px"><button class="btn" data-a="trash">휴지통 · '+recentTrash().length+'</button><button class="btn" data-a="backups">자동 백업</button></div>';
    if (!S.workouts.length)
      return tools+`<div class="empty">${I.cal}<p>아직 기록이 없어요.</p><button class="btn pri" data-a="restore">백업에서 기록 가져오기</button><p class="mute small">아이폰은 파일 앱에 저장한 JSON을 선택하세요.</p></div>`;
    let h = tools+calendarView(),
      last = '';
    const begin=monthAt(ui.monthOffset||0),end=monthAt((ui.monthOffset||0)+1);
    const shown=S.workouts.filter(w=>ui.filterDate?localDate(w.start)===ui.filterDate:ui.allDates||(w.start>=begin&&w.start<end));
    if(!shown.length)h+='<p class="small mute">이 기간에 운동 기록이 없어요.</p>';
    for (const w of shown) {
      const m = monthStr(w.start);
      if (ui.allDates && m !== last) {
        h += `<div class="grp">${m}</div>`;
        last = m;
      }
      h += `<button class="card" style="display:block;width:100%;text-align:left;margin-bottom:10px" data-a="hist" data-id="${esc(w.id)}">
   <div class="row"><span class="h sp" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(w.title)}</span><span class="mute small">${dayStr(w.start)}</span></div>
   <p class="mute small" style="margin:4px 0">${esc(w.exercises.map(e => exInfo(e.ex).name).join(', '))}</p>
   <span class="mute small num">${dur(elapsed(w) / 1000)} · ${vol(wVol(w))} · ${wSets(w)}세트</span></button>`;
    }
    return h;
  }

  function trainedIds() {
    const c = {};
    for (const w of S.workouts)
      for (const e of w.exercises) c[e.ex] = (c[e.ex] || 0) + 1;
    return Object.keys(c).sort((a, b) => c[b] - c[a]);
  }
  function e1Points(id) {
    const pts = [];
    for (const w of [...S.workouts].reverse()) {
      let b = 0;
      for (const e of w.exercises)
        if (e.ex === id)
          for (const s of e.sets)
            if (s.done && !s.warm && s.r > 0) b = Math.max(b, e1(s.w, s.r));
      if (b > 0) pts.push({ t: w.start, v: Math.round(b) });
    }
    return pts;
  }
  // ---------- 분석 대시보드 ----------
  const DAY = 864e5,
    MAIN = ['squat', 'bench', 'deadlift', 'ohp'];
  const RPE = ['', '쉬웠어요', '적당했어요', '힘들었어요', '한계였어요'];
  const volIn = (a, b) =>
    S.workouts
      .filter(w => w.start >= a && w.start < b)
      .reduce((t, w) => t + wVol(w), 0);
  function sessBest(w, id) {
    let b = 0;
    for (const e of w.exercises)
      if (e.ex === id)
        for (const s of e.sets)
          if (s.done && !s.warm && s.r > 0 && s.w > 0)
            b = Math.max(b, e1(s.w, s.r));
    return b;
  }
  function liftTrend(id) {
    const now = Date.now(),
      pts = e1Points(id).filter(p => p.t >= now - 56 * DAY);
    if (!pts.length) return null;
    const last = pts.slice(-2),
      recent = Math.max(...last.map(p => p.v)),
      base = pts.length > 2 ? pts[0].v : pts[0].v,
      best = Math.max(...pts.map(p => p.v));
    const ch = pts.length >= 2 ? ((recent - base) / base) * 100 : 0,
      lastV = pts[pts.length - 1].v;
    const status =
      pts.length < 2 ? 'new' : ch >= 2 ? 'up' : ch <= -3 ? 'down' : 'flat';
    return {
      id,
      pts,
      recent,
      base,
      best,
      ch,
      lastV,
      status,
      dropFromBest: ((best - lastV) / best) * 100,
    };
  }
  function weeklyBest(id, n = 8) {
    const ws = weekStart(),
      out = [];
    for (let i = n - 1; i >= 0; i--) {
      const s = ws - i * 7 * DAY;
      let b = 0;
      for (const w of S.workouts)
        if (w.start >= s && w.start < s + 7 * DAY)
          b = Math.max(b, sessBest(w, id));
      out.push({ s, v: volIn(s, s + 7 * DAY), b });
    }
    return out;
  }
  const checkFields=[['수면','충분','보통','부족'],['근육통','없음','약함','심함'],['전신 피로','낮음','보통','높음'],['운동 의욕','높음','보통','낮음'],['통증','없음','약함','심함']];
  const todayCheck=()=>S.readiness?.day===localDate(Date.now())?S.readiness.values:null;
function summary4(v){
 return checkFields.map(([k,...opts],i)=>`${k} ${opts[v[i]]??'미입력'}`).join(' · ');
}
function status4(v){
 if(!v)return '운동 전 체크';
 if(v[4]>0)return '통증 확인 필요';
 if(v.slice(0,4).includes(2))return '오늘 계획 검토';
 return '체크 완료';
}
function home4(plan){
 const v=todayCheck(),p=S.active||plan;
 return `<section class="card" style="margin:12px 0;padding:15px"><div class="row"><b class="sp">오늘의 컨디션</b><button class="link2" data-a="condition">${v?'수정':'입력하기'} ›</button></div>
 ${v?`<div class="kick" style="color:${v.includes(2)||v[4]?'var(--acc)':'var(--ok)'}">${status4(v)}</div><p class="small" style="line-height:1.65">${summary4(v)}</p>
 <p class="small mute">${p?`남은 본 세트 ${p.exercises.reduce((n,e)=>n+workSets(e).filter(s=>!s.done).length,0)}개 · `:''}${v[4]?'통증이 있는 날은 증량 제안을 숨겨요.':v.includes(2)?'시작 전 세트 수와 중량을 확인하세요.':'계획은 그대로 유지돼요.'}</p>`:'<p class="mute small">수면부터 통증까지 다섯 항목을 확인해 보세요.</p>'}
 </section>`;
}
function conditionSheet(){
 const values=todayCheck()||[];
 const recent=Object.entries(S.dailyChecks||{}).filter(([d])=>d<localDate(Date.now())).sort(([a],[b])=>b.localeCompare(a)).slice(0,6);
 sheet(`<div class="phead"><h2>오늘의 컨디션</h2><button data-a="close">닫기</button></div>
 ${checkFields.map(([label,...opts],i)=>`<div style="margin:8px 0"><b class="small">${label}</b><div class="pick3" role="group" aria-label="${label}">${opts.map((o,j)=>`<button data-a="check4" data-field="${i}" data-val="${j}" aria-pressed="${values[i]===j}">${o}</button>`).join('')}</div></div>`).join('')}
 <p class="small mute" id="feedback4" aria-live="polite">중량과 진도는 자동으로 바뀌지 않아요.</p><button class="btn pri" data-a="saveCondition">저장</button>
 ${recent.length?`<details style="margin-top:16px"><summary>최근 체크 기록</summary>${recent.map(([d,v])=>`<p class="small"><b>${esc(d)}</b><br>${summary4(v)}</p>`).join('')}</details>`:''}`);
}
function read4(){
 return checkFields.map((_,i)=>Number(document.querySelector(`[data-a="check4"][data-field="${i}"][aria-pressed="true"]`)?.dataset.val??-1));
}
function save4(){
 const values=read4(),day=localDate(Date.now());
 const missing=values.indexOf(-1);
 if(missing>=0){$('#feedback4').textContent=checkFields[missing][0]+' 항목을 선택하세요';return}
 const history={...S.dailyChecks};
 if(S.readiness?.day)history[S.readiness.day]=S.readiness.values;
 history[day]=values;
 S.dailyChecks=Object.fromEntries(Object.entries(history).sort(([a],[b])=>b.localeCompare(a)).slice(0,90));
 S.readiness={day,values};
 if(S.active&&!S.active.revising&&localDate(S.active.start)===day)S.active.check4=values.slice();
 closeSheet();saveState();render();toast('오늘의 분석에 반영했어요');
}
  function analyze() {
    const now = Date.now(),
      R = [];
    let score = 0;
    const check=todayCheck();
    if(check){
      const high=check.filter(n=>n===2).length;
      if(high)score+=high===1?2:3;
      R.push([high||check[4]?'warn':'ok',summary4(check)]);
    }
    const last7 = volIn(now - 7 * DAY, now + 1),
      prev28 = volIn(now - 35 * DAY, now - 7 * DAY),
      weeksPrev = Math.min(
        4,
        Math.max(
          0,
          Math.floor(
            (now - Math.min(...S.workouts.map(w => w.start))) / (7 * DAY)
          ) - 0
        )
      );
    const avgWeek = weeksPrev > 0 ? prev28 / weeksPrev : 0,
      acwr = avgWeek > 0 ? last7 / avgWeek : null;
    if (acwr != null) {
      if (acwr > 1.5) {
        score += 2;
        R.push([
          'bad',
          `최근 7일 운동량이 평소(4주 평균)보다 ${Math.round((acwr - 1) * 100)}% 많아요`,
        ]);
      } else if (acwr > 1.3) {
        score += 1;
        R.push([
          'warn',
          `최근 7일 운동량이 평소보다 ${Math.round((acwr - 1) * 100)}% 많아요`,
        ]);
      } else if (acwr < 0.7) {
        R.push([
          'ok',
          `최근 7일 운동량이 평소보다 ${Math.round((1 - acwr) * 100)}% 적어요. 운동량만으로 회복 여부를 판단하기 어려워요`,
        ]);
      } else R.push(['ok', '최근 7일 운동량이 평소 수준이에요']);
    }
    const days = new Set(S.workouts.map(w => new Date(w.start).toDateString()));
    let streak = 0;
    for (let d = 0; d < 14; d++) {
      const k = new Date(now - d * DAY).toDateString();
      if (days.has(k)) streak++;
      else if (d > 0) break;
    }
    if (streak >= 5) {
      score += 2;
      R.push(['bad', `${streak}일 연속으로 운동했어요`]);
    } else if (streak >= 3) {
      score += 1;
      R.push(['warn', `${streak}일 연속으로 운동했어요`]);
    }
    const lastW = S.workouts[0],
      since = lastW ? Math.floor((now - lastW.start) / DAY) : null;
    if (since != null && since >= 4)
      R.push(['ok', `마지막 운동 후 ${since}일 쉬었어요`]);
    for (const id of MAIN) {
      const t = liftTrend(id);
      if (t && t.pts.length >= 3 && t.dropFromBest >= 7) {
        score += 2;
        R.push([
          'bad',
          `${exInfo(id).name} 추정 1RM이 최근 최고보다 ${Math.round(t.dropFromBest)}% 낮아요`,
        ]);
        break;
      }
    }
    let fails = 0;
    for (const w of S.workouts.slice(0, 2))
      for (const e of w.exercises)
        for (const s of e.sets)
          if (s.done && !s.warm && !s.amrap && s.r < s.t) fails++;
    if (fails >= 3) {
      score += 1;
      R.push([
        'warn',
        `최근 2번 운동에서 목표 횟수를 못 채운 세트가 ${fails}개예요`,
      ]);
    }
    const rp = S.workouts
      .slice(0, 3)
      .map(w => w.rpe)
      .filter(Boolean);
    if (rp.length) {
      const a = rp.reduce((x, y) => x + y, 0) / rp.length;
      if (rp[0] === 4) {
        score += 1;
        R.push(['warn', '지난 운동을 "한계였어요"로 기록했어요']);
      }
      if (a >= 3.4) {
        score += 1;
        R.push([
          'warn',
          `최근 운동 체감 강도가 높아요 (평균 ${a.toFixed(1)}/4)`,
        ]);
      } else
        R.push(['ok', `최근 체감 강도는 무난해요 (평균 ${a.toFixed(1)}/4)`]);
    }
    const ups = MAIN.map(liftTrend).filter(t => t && t.status === 'up').length;
    let v;
    if(check?.[4])v=['bad','통증 확인 필요','통증을 기록해 증량과 대체 운동 추천을 숨겼어요. 기존 운동 계획은 유지돼요.'];
    else if (score >= 4)
      v = [
        'bad',
        '휴식이나 디로드를 권해요',
        '오늘은 쉬거나, 평소 무게의 60~70%로 가볍게 하세요. 통증이 있으면 꼭 쉬세요.',
      ];
    else if (score >= 2)
      v = [
        'warn',
        '가볍게, 컨디션 보며 하세요',
        '계획대로 하되 몸이 무거우면 마지막 세트나 보조 운동을 줄이세요.',
      ];
    else if (fails >= 3)
      v = [
        'warn',
        '목표 미달 세트를 확인하세요',
        '최근 두 번의 운동에서 목표보다 적게 수행한 세트가 있어요. 종목별 기록과 체감 강도를 확인하세요.',
      ];
    else
      v = [
        'ok',
        check?'오늘의 기록을 확인하세요':'운동 기록만으로는 판단이 어려워요',
        check?'입력한 컨디션과 최근 운동 기록을 함께 확인하세요.':'수면, 근육통, 피로를 입력하면 분석에 반영해요.',
      ];
    return { v, R, acwr, last7, avgWeek, score };
  }

  function vAnalysis() {
    if (!S.workouts.length)
      return home4(curProg()?buildWorkout(nextDay()):null)+`<div class="empty">${I.chart}<p>운동을 몇 번 기록하면<br>성과와 컨디션을 분석해 드려요.</p></div>`;
    const A = analyze(),
      col = { ok: 'var(--ok)', warn: 'var(--warn)', bad: 'var(--bad)' };
    const trained = MAIN.filter(id => e1Points(id).length)
      .concat(
        trainedIds().filter(id => !MAIN.includes(id) && exInfo(id).barbell)
      )
      .slice(0, 6);
    if (!trained.includes(ui.anEx)) ui.anEx = trained[0];
    let h =
      `<div class="card" style="box-shadow:inset 0 0 0 2px ${col[A.v[0]]}"><div class="kick" style="color:${col[A.v[0]]}">오늘의 컨디션</div><button class="btn" style="margin:10px 0" data-a="condition">${todayCheck()?'컨디션 수정':'컨디션 입력'}</button><p class="big">${A.v[1]}</p><p class="mute" style="margin:6px 0 10px">${A.v[2]}</p>` +
      A.R.map(
        ([c, t]) =>
          `<div class="row" style="align-items:flex-start;gap:8px;margin:5px 0;font-size:14px"><i style="flex:none;width:8px;height:8px;border-radius:50%;margin-top:6px;background:${col[c]}"></i><span>${esc(t)}</span></div>`
      ).join('') +
      (A.R.length
        ? ''
        : '<p class="mute small">기록이 더 쌓이면 근거를 더 보여드려요.</p>') +
      `</div>`;
    // 운동량 비율
    if (A.acwr != null) {
      const pct = (Math.min(2, A.acwr) / 2) * 100;
      h += `<div class="card"><div class="row"><p class="h sp">운동량 비율</p><span class="num" style="font-weight:800;font-size:20px">${A.acwr.toFixed(2)}</span></div>
  <p class="mute small" style="margin:4px 0 10px">최근 7일 ${vol(A.last7)} ÷ 평소 주간 ${vol(A.avgWeek)}</p>
  <div style="position:relative;height:12px;border-radius:9px;background:linear-gradient(90deg,#8d96b3 0 35%,var(--ok) 35% 65%,var(--warn) 65% 75%,var(--bad) 75%)"><i style="position:absolute;top:-4px;left:calc(${pct}% - 2px);width:4px;height:20px;border-radius:2px;background:#fff"></i></div>
  <div class="row mute small" style="margin-top:6px"><span class="sp">0.7↓ 적음</span><span class="sp" style="text-align:center">0.8~1.3 적정</span><span>1.5↑ 과함</span></div></div>`;
    } else
      h += `<div class="card"><p class="h">운동량 비율</p><p class="mute small" style="margin:6px 0 0">2주 이상 기록이 쌓이면 최근 운동량이 평소보다 많은지 적은지 비교해 드려요.</p></div>`;
    // 종목별 성과
    const trends = trained.map(liftTrend).filter(Boolean);
    if (trends.length) {
      const lab = {
        up: ['상승', 'var(--ok)'],
        flat: ['정체', 'var(--warn)'],
        down: ['하락', 'var(--bad)'],
        new: ['기록 1회', 'var(--mute)'],
      };
      h +=
        `<div class="card"><p class="h">종목별 성과 <span class="mute small" style="font-weight:500">최근 8주 추정 1RM</span></p>` +
        trends
          .map(t => {
            const [l, c] = lab[t.status];
            const sp =
              t.pts.length > 1
                ? (() => {
                    const vs = t.pts.map(p => p.v),
                      lo = Math.min(...vs),
                      hi = Math.max(...vs) || 1,
                      r = hi - lo || 1;
                    return `<svg viewBox="0 0 60 20" width="60" height="20" style="flex:none"><polyline points="${vs.map((v, i) => `${((i / (vs.length - 1)) * 58 + 1).toFixed(1)},${(19 - ((v - lo) / r) * 18).toFixed(1)}`).join(' ')}" fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round"/></svg>`;
                  })()
                : '';
            return `<div class="row" style="padding:9px 0;border-bottom:1px solid var(--line)"><span class="sp">${esc(exInfo(t.id).name)}<br><span class="mute small num">${fmtW(t.base)} → ${fmtW(t.recent)}kg</span></span>${sp}<span style="text-align:right;min-width:64px"><b style="color:${c}">${l}</b><br><span class="small num" style="color:${c}">${t.pts.length > 1 ? (t.ch >= 0 ? '+' : '') + t.ch.toFixed(1) + '%' : ''}</span></span></div>`;
          })
          .join('') +
        `</div>`;
    }
    // 볼륨 vs 1RM
    if (ui.anEx) {
      const wk = weeklyBest(ui.anEx),
        vb = wk.filter(x => x.v > 0),
        bb = wk.filter(x => x.b > 0);
      let insight =
        '한 주에 운동을 2번 이상, 2주 이상 기록하면 볼륨과 1RM이 같이 움직이는지 알려드려요.';
      if (vb.length >= 2 && bb.length >= 2) {
        const half = a => {
          const m = Math.floor(a.length / 2) || 1;
          return [a.slice(0, m), a.slice(m)];
        };
        const [v1, v2] = half(vb).map(
            a => a.reduce((x, y) => x + y.v, 0) / a.length
          ),
          [b1, b2] = half(bb).map(a => Math.max(...a.map(y => y.b)));
        const vu = v2 > v1 * 1.05,
          vd = v2 < v1 * 0.95,
          bu = b2 > b1 * 1.015,
          bd = b2 < b1 * 0.985;
        insight =
          vu && bu
            ? '볼륨이 늘면서 1RM도 오르고 있어요. 지금 훈련이 잘 먹히고 있어요.'
            : vu && bd
              ? '볼륨은 늘었는데 1RM이 떨어졌어요. 과훈련 신호예요. 1주 정도 무게와 세트를 줄이는 디로드를 권해요.'
              : vu && !bu
                ? '볼륨은 늘었는데 1RM이 그대로예요. 회복이 따라가지 못하는 신호일 수 있어요. 잠·식사를 챙기거나 보조 운동을 줄여 보세요.'
                : vd && bd
                  ? '볼륨과 1RM이 같이 줄었어요. 운동 빈도를 다시 올려 보세요.'
                  : vd && bu
                    ? '볼륨을 줄였는데 1RM은 올랐어요. 피로가 빠지면서 힘이 드러난 거예요.'
                    : bu
                      ? '볼륨은 비슷하고 1RM이 오르고 있어요. 좋아요.'
                      : bd
                        ? '볼륨은 비슷한데 1RM이 떨어졌어요. 피로가 쌓였는지 살펴보세요.'
                        : '볼륨과 1RM 모두 큰 변화가 없어요. 정체가 2~3주 넘게 이어지면 프로그램 변화를 고려해 보세요.';
      }
      h += `<div class="card"><div class="row"><p class="h sp">주간 볼륨 vs 1RM</p><select id="anEx" style="background:var(--card2);border:0;border-radius:10px;padding:8px;max-width:52%">${trained.map(id => `<option value="${id}" ${id === ui.anEx ? 'selected' : ''}>${esc(exInfo(id).name)}</option>`).join('')}</select></div>
  <div class="row small mute" style="gap:14px;margin-top:8px"><span><i style="display:inline-block;width:10px;height:10px;border-radius:2px;background:#3d7bff55;margin-right:4px"></i>전체 주간 볼륨</span><span><i style="display:inline-block;width:12px;height:3px;background:var(--ok);margin-right:4px;vertical-align:middle"></i>${esc(exInfo(ui.anEx).name)} 1RM</span></div>
  <div class="chart"><svg id="combo"></svg></div><p style="margin:8px 0 0;font-size:14px">${insight}</p></div>`;
    }
    h += `<p class="mute small" style="text-align:center;margin:4px 8px 0">기록과 체감 강도로 계산한 참고용 분석이에요. 아프거나 몸이 안 좋으면 숫자와 상관없이 쉬세요.</p>`;
    return h;
  }
  function drawCombo() {
    const s = $('#combo');
    if (!s || !ui.anEx) return;
    const W = s.clientWidth,
      H = s.clientHeight;
    if (!W) return;
    const wk = weeklyBest(ui.anEx),
      l = 34,
      r = 34,
      t = 10,
      b = 22,
      cw = (W - l - r) / wk.length,
      maxV = Math.max(1, ...wk.map(x => x.v));
    const bs = wk.filter(x => x.b > 0).map(x => x.b);
    let lo = bs.length ? Math.min(...bs) : 0,
      hi = bs.length ? Math.max(...bs) : 1;
    if (hi - lo < 5) {
      lo -= 5;
      hi += 5;
    }
    const y2 = v => t + (H - t - b) * (1 - (v - lo) / (hi - lo));
    let o = '';
    wk.forEach((x, i) => {
      const bh = ((H - t - b) * x.v) / maxV;
      o += `<rect x="${(l + i * cw + cw * 0.18).toFixed(1)}" y="${(H - b - bh).toFixed(1)}" width="${(cw * 0.64).toFixed(1)}" height="${bh.toFixed(1)}" rx="3" fill="#3d7bff55"/>`;
      const d = new Date(x.s);
      if (i % 2 === 1 || i === 7)
        o += `<text x="${(l + i * cw + cw / 2).toFixed(1)}" y="${H - 6}" fill="#8d96b3" font-size="10" text-anchor="middle">${i === 7 ? '이번주' : d.getMonth() + 1 + '/' + d.getDate()}</text>`;
    });
    const pts = wk
      .map((x, i) => (x.b > 0 ? [l + i * cw + cw / 2, y2(x.b)] : null))
      .filter(Boolean);
    if (pts.length > 1)
      o += `<polyline points="${pts.map(p => p.map(n => n.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="#2fbf71" stroke-width="2.5" stroke-linejoin="round"/>`;
    o += pts
      .map(
        p =>
          `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3.5" fill="#2fbf71"/>`
      )
      .join('');
    o += `<text x="${l - 6}" y="${t + 8}" fill="#8d96b3" font-size="10" text-anchor="end">${(maxV / 1000).toFixed(1)}t</text>`;
    if (bs.length)
      o += `<text x="${W - r + 6}" y="${(y2(hi) + 4).toFixed(1)}" fill="#2fbf71" font-size="10">${Math.round(hi)}</text><text x="${W - r + 6}" y="${(y2(lo) + 4).toFixed(1)}" fill="#2fbf71" font-size="10">${Math.round(lo)}</text>`;
    s.innerHTML = o;
  }
function reportData(w){
 const sets=wSets(w),planned=w.plan?.reduce((n,e)=>n+workSets(e).length,0)||0;
 const prev=S.workouts.find(x=>x.start<w.start&&(w.pid&&w.day!=null?x.pid===w.pid&&x.day===w.day:!x.pid&&x.title===w.title&&JSON.stringify(x.exercises.map(e=>e.ex))===JSON.stringify(w.exercises.map(e=>e.ex))));
 const delta=prev?wVol(w)-wVol(prev):0;
 const change=prev?`${localDate(prev.start)} 대비 ${delta>0?'+':delta<0?'−':''}${vol(Math.abs(delta))} · ${wSets(w)-wSets(prev)>0?'+':''}${wSets(w)-wSets(prev)}세트`:'비교할 이전 동일 루틴이 없어요';
 const pr=recordBook().get(w.id)||[],miss=[];
 for(const e of w.exercises){
   const short=workSets(e).filter(s=>s.done&&!s.amrap&&+s.t>+s.r);
   if(short.length)miss.push(`${exInfo(e.ex).name} · ${short.length}세트에서 총 ${short.reduce((a,s)=>a+s.t-s.r,0)}회 부족`);
 }
 const metrics=[['운동 시간',dur(elapsed(w)/1000)],['총 볼륨',vol(wVol(w))],['본 세트',sets+'세트'],['세트 달성률',planned?Math.round(100*sets/planned)+'%':'계획 없음']];
 const notes=[...pr.map(p=>`★ ${exInfo(p.id).name} 추정 1RM ${p.old} → ${p.score}${unit(p.id)}`),...miss,...(planned>sets?[`미완료 ${planned-sets}세트`]:[]),...(Array.isArray(w.progressNotes)?w.progressNotes.map(t=>'완료 당시 · '+t):[])];
 return {change,metrics,notes,planned,sets,pr,miss};
}

function showReport(w){
 if(!w)return;
 const {change,metrics,notes,planned,sets,pr}=reportData(w),id=esc(w.id);
 sheet(`<div class="phead"><h2>운동 리포트</h2><button data-a="close">닫기</button></div>
 <section class="card recap"><span class="small">${localDate(w.start)}　·　최고 기록 ${pr.length}건</span><h2>${esc(w.title)}</h2>
 <div class="results2">${metrics.map(([k,v])=>`<div>${k}<strong>${v}</strong></div>`).join('')}</div>
 ${planned?`<progress max="${planned}" value="${sets}"></progress><div class="small mute">계획 ${planned}세트 중 ${sets}세트 완료</div>`:''}
 <p class="small">${change}</p></section>
 <h3>체감 강도</h3><div class="feel2">${RPE.slice(1).map((v,i)=>`<button data-a="rate2" data-id="${id}" data-n="${i+1}" aria-pressed="${w.rpe===i+1}">${v}</button>`).join('')}</div>
 ${notes.map(v=>`<div class="note2">${esc(v)}</div>`).join('')}
 <div class="row" style="margin-top:16px"><button class="btn" data-a="png2" data-id="${id}">이미지 저장</button><button class="btn pri" data-a="share2" data-id="${id}">${navigator.share?'공유하기':'요약 복사'}</button></div>
 <button class="btn ghost" data-a="hist" data-id="${id}">세트별 기록 보기</button>`);
}

async function exportReport(w,share){
 if(!w)return;
 const {metrics,notes,change}=reportData(w);
 const lines=[localDate(w.start),w.title,...metrics.map(m=>m.join('  ')),change,...(RPE[w.rpe]?[`체감 강도 · ${RPE[w.rpe]}`]:[]),...notes];
 try{
 if(share){
   const text=lines.join('\n');
   if(navigator.share)await navigator.share({title:'운동 리포트',text});
   else {await navigator.clipboard.writeText(text);toast('요약을 복사했어요')}
   return;
 }
 const c=document.createElement('canvas');c.width=1080;c.height=1080+Math.min(12,lines.length-7)*82;
 const ctx=c.getContext('2d');ctx.fillStyle='#151619';ctx.fillRect(0,0,c.width,c.height);
 const draw=(t,x,y,size,color,width=930)=>{ctx.fillStyle=color;ctx.font=`bold ${size}px system-ui, sans-serif`;ctx.fillText(t,x,y,width)};
 draw('///   LIFTLOG     •     '+lines[0],70,110,38,'#ff854b');
 draw(w.title,70,248,78,'white');
 metrics.forEach(([k,v],i)=>{const x=70+i%2*480,y=408+Math.floor(i/2)*220;draw(k,x,y,36,'#bbbfc7');draw(v,x,y+88,67,'#ff854b',435)});
 draw(change,70,890,40,'white');
 lines.slice(7,19).forEach((t,i)=>draw(i===11&&lines.length>19?`외 ${lines.length-18}건`:t,70,1000+82*i,36,'#e6e7eb'));
 const link=document.createElement('a');link.download=`LiftLog-${lines[0]}.png`;link.href=c.toDataURL('image/png');document.body.append(link);link.click();link.remove();
 }catch(e){if(e.name!=='AbortError')toast('내보내지 못했어요. 브라우저 권한을 확인해 주세요')}
}

function series3(id){
 const rows=[];
 for(const w of S.workouts){
   const exercises=w.exercises.filter(e=>e.ex===id),sets=exercises.flatMap(workSets).filter(s=>s.done);
   if(!sets.length)continue;
   const plan=w.plan?.filter(e=>e.ex===id).flatMap(workSets)||[];
   const peak=Math.max(...sets.map(s=>+s.w||0));
   const reps=Math.max(...sets.map(s=>+s.r||0));
   const best=Math.max(...sets.filter(s=>+s.w===peak).map(s=>+s.r||0),0);
   const volume=sets.reduce((v,s)=>v+s.w*s.r,0);
   const rm=Math.round(sessBest(w,id)*10)/10;
   rows.push({w,sets,plan,peak,reps,best,volume,rm,pct:exercises.some(e=>e.pct)});
 }
 return rows.sort((a,b)=>a.w.start-b.w.start);
}
function advice3(id,rows){
 const r=rows.at(-1),w=r.w,u=unit(id);
 const prev=rows.slice(0,-1).reverse().find(p=>w.pid?p.w.pid===w.pid&&p.w.day===w.day:!p.w.pid);
 const top=r.peak?`${fmtW(r.peak)}${u} × ${r.best}회`:`한 세트 최대 ${r.reps}회`;
 const missed=r.sets.filter(s=>!s.amrap&&+s.t>+s.r);
 const short=Math.max(0,r.plan.length-r.sets.length);
 const ready=x=>x.plan.length===x.sets.length&&x.sets.every(s=>s.t>0&&s.r>=s.t)&&x.w.rpe!==4;
 if(todayCheck()?.[4])return ['통증 확인 필요','오늘은 증량 제안을 숨겼어요.'];
 if(short||missed.length)return ['목표 먼저 채우기',`지난 기록 ${top}. ${[short?`미완료 ${short}세트`:'',missed.length?`목표 반복 미달 ${missed.length}세트`:''].filter(Boolean).join(' · ')}가 있어요. 다음에는 기존 목표부터 확인하세요.`];
 if(w.rpe===4)return ['증량 보류',`지난 기록 ${top}. 체감 강도를 한계로 기록했어요. 다음 운동 전 컨디션을 확인하세요.`];
 if(r.pct){
 const prog=r.sets.find(s=>s.prog);
 return ['프로그램 중량 따르기',`지난 기록 ${top}. ${prog?`증량 기준 세트에서 ${prog.r}회 수행했어요. `:''}훈련 최대 중량과 세트별 비율로 계산된 프로그램을 확인하세요.`];
 }
 if(!ready(r))return ['비교 기준 만들기',`지난 기록 ${top}. 다음 운동에서 목표 반복 수와 완료 세트를 함께 남겨 보세요.`];
 if(w.pid)return ['다음 프로그램 확인',`지난 기록 ${top}. 목표를 채웠어요. 프로그램에 반영된 중량과 횟수를 먼저 확인하세요.`];
 if(!prev||!ready(prev)||prev.peak!==r.peak||prev.sets.length!==r.sets.length||!r.sets.every((s,i)=>s.w===prev.sets[i].w&&s.t===prev.sets[i].t))return ['한 번 더 확인',`지난 기록 ${top}. 같은 중량과 세트 구성으로 목표를 두 번 연속 채우면 다음 단계를 제안해요.`];
 const next=nextW(id,r.peak);
 if(r.peak>0&&next>r.peak&&next<=r.peak*1.1&&r.sets.every(s=>s.w===r.peak))return ['다음 중량 후보',`${fmtW(r.peak)} → ${fmtW(next)}${u} · 같은 구성으로 두 번 연속 달성했어요. 기구의 중량 간격을 확인하세요.`];
 return ['반복 수 늘리기',`두 번 연속 달성했어요. 첫 본 세트 ${r.sets[0].r}회 → ${+r.sets[0].r+1}회를 다음 목표로 고려해 보세요.`];
}
function metric3(id,m){
 const label={peak:'최고 중량',rm:'추정 1RM',volume:'총 볼륨',reps:'최대 반복'}[m];
 const u=m==='reps'?'회':unit(id);
 return {label,u,key:id+'|'+m,show:v=>Number(fmtW(v)).toLocaleString('ko-KR')+u};
}
function chart3(rows,m,show){
 const vals=rows.map(r=>r[m]),hi=Math.max(...vals),lo=Math.min(...vals),n=rows.length;
 const xy=(v,i)=>[n===1?154:18+i*272/(n-1),hi===lo?68:113-(v-lo)*89/(hi-lo)];
 const pts=vals.map(xy),d='M'+pts.map(p=>p.join(',')).join(' L');
 const labels=[...new Set([0,n-1])].map(i=>`<text x="${pts[i][0]}" y="${pts[i][1]-11}" text-anchor="${n===1?'middle':i?'end':'start'}" fill="currentColor" font-size="11">${show(vals[i])}</text>`).join('');
 return `<svg viewBox="0 0 308 132" role="img" aria-label="운동 순서별 추이, ${n}회"><defs><linearGradient id="growthFill" x2="0" y2="1"><stop stop-color="#ff8039" stop-opacity=".35"/><stop offset="1" stop-color="#ff8039" stop-opacity="0"/></linearGradient></defs>${[31,72,113].map(y=>`<path d="M10 ${y}H298" stroke="#ffffff20" stroke-dasharray="3 4"/>`).join('')}
 <path d="${d} L${pts.at(-1)[0]} 131 L${pts[0][0]} 131Z" fill="url(#growthFill)"/><path d="${d}" fill="none" stroke="var(--acc)" stroke-width="2.6" stroke-linejoin="round"/>
 ${pts.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="${i===n-1?4:n>40?1:2.8}" fill="#ffa067"/>`).join('')}${labels}</svg>`;
}
function upcoming3(id){
 const p=curProg();if(!p)return '';
 for(let i=0;i<p.days.length;i++){
   const day=(nextDay()+i)%p.days.length;
   if(!dayEx(p,day).some(e=>e.ex===id))continue;
   const e=buildWorkout(day).exercises.find(e=>e.ex===id);
   const ss=workSets(e),high=Math.max(...ss.map(s=>s.w)),s=ss.find(s=>s.w===high);
   if(!s)return '';
   return `Day ${day+1} 예정 · ${ss.length}세트 · ${high?'최고 '+fmtW(high)+unit(id)+' × ':''}${s.t}회${s.amrap?'+':''}`;
 }
 return '';
}
function growth3(){
 const ids=trainedIds().filter(id=>series3(id).length);
 if(!ids.length)return '<div class="empty">본 세트를 완료하면 종목별 성장 기록을 볼 수 있어요.</div>';
 const id=ui.gid=ids.includes(ui.gid)?ui.gid:ids[0],all=series3(id);
 const modes=all.some(r=>r.peak)?['peak','rm','volume','reps']:['reps'];
 const m=ui.gmode=modes.includes(ui.gmode)?ui.gmode:modes[0],{label,key,show}=metric3(id,m);
 const days=ui.gdays??0,rows=all.filter(r=>!days||r.w.start>=periodDate(new Date().setHours(0,0,0,0),1-days));
 const goal=Number(S.liftGoals?.[key])||0,high=Math.max(...all.map(r=>r[m])),last=rows.at(-1);
 const [title,advice]=advice3(id,all),plan=upcoming3(id);
 const delta=last?last[m]-rows[0][m]:0;
 const controls=(a,opts,sel)=>`<div class="pick3">${opts.map(([v,t])=>`<button data-a="${a}" data-v="${v}" aria-pressed="${v===sel}">${t}</button>`).join('')}</div>`;
 const goals=ids.flatMap(i=>['peak','rm','volume','reps'].map(k=>{const info=metric3(i,k),v=Number(S.liftGoals?.[info.key]);if(!v)return '';
 const best=Math.max(...series3(i).map(r=>r[k]));
 return `<button class="goalRow3" data-a="jump3" data-id="${esc(i)}" data-v="${k}"><b>${esc(exInfo(i).name)}</b><span>${info.label} · ${info.show(v)} ${best>=v?'✓':Math.floor(best/v*100)+'%'}</span></button>`})).join('');
 return `<div class="growth3">
 <label class="field"><select id="growthEx" aria-label="성장 기록 종목">${ids.map(i=>`<option value="${esc(i)}" ${i===id?'selected':''}>${esc(exInfo(i).name)}</option>`).join('')}</select></label>
 <section class="card">${controls('metric3',modes.map(k=>[k,metric3(id,k).label]),m)}
 ${last?`<div class="row"><div class="sp"><small>기간 내 최근 · ${localDate(last.w.start)}</small><strong>${show(last[m])}</strong></div><div class="diff3">${rows.length>1?`첫 기록 대비<br>${delta>0?'+':delta<0?'−':''}${show(Math.abs(delta))}`:'첫 기록'}</div></div>
 ${chart3(rows,m,show)}
 <div class="row"><small class="sp">${localDate(rows[0].w.start)}</small><small>${rows.length}회 기록</small></div>`:'<p>이 기간에는 기록이 없어요.</p>'}
 ${controls('range3',[[28,'4주'],[84,'12주'],[0,'전체']],days)}
 <small>${{rm:'중량과 반복 수로 추정한 값이에요.',reps:'한 세트에서 가장 많이 반복한 횟수예요.',peak:'완료한 본 세트 중 가장 무거운 중량이에요.',volume:'본 세트별 중량 × 반복 수의 합계예요.'}[m]}</small></section>
 <section class="card"><div class="row"><h3 class="sp">${label} 목표</h3><button class="link2" data-a="goal3">${goal?'목표 수정':'목표 설정'}</button></div>
 ${goal?`<b>${show(high)} / ${show(goal)}</b><progress value="${Math.min(high,goal)}" max="${goal}"></progress><small>전체 최고 기준 · ${high>=goal?'목표 달성 ✓':Math.floor(high/goal*100)+'% · '+show(goal-high)+' 남음'}</small>`:`<small>전체 최고 ${show(high)} · 종목별로 목표를 정해 보세요.</small>`}</section>
 <section class="card coach3"><small>최근 운동 기준 · ${localDate(all.at(-1).w.start)}</small><h3>${title}</h3><p>${advice}</p>${plan?`<b>${plan}</b>`:''}<small>참고용 제안이에요. 기존 프로그램과 자동 증량은 그대로 유지돼요.</small></section>
 ${goals?`<section class="card"><h3>내 목표</h3>${goals}</section>`:''}
 <section class="card"><h3>운동별 ${label}</h3>${[...rows].reverse().map(r=>`<button class="goalRow3" data-a="hist" data-id="${esc(r.w.id)}"><span>${localDate(r.w.start)} · ${r.sets.length}세트</span><b>${show(r[m])} ›</b></button>`).join('')||'<small>기록 없음</small>'}</section></div>`;
}
function goal3(){
 const {key,u,label}=metric3(ui.gid,ui.gmode),goal=Number(S.liftGoals?.[key])||0;
 sheet(`<div class="phead"><h2>${label} 목표</h2><button data-a="close">닫기</button></div><p>${esc(exInfo(ui.gid).name)}</p><label class="field">목표 (${u})<input type="number" inputmode="${u==='회'?'numeric':'decimal'}" id="liftGoal" value="${goal||''}" placeholder="목표 입력"></label><button class="btn pri" data-a="save3">목표 저장</button>${goal?'<button class="btn ghost" data-a="clear3">이 목표 해제</button>':''}`);
}
  function vStats() {
    const seg = `<div class="row" style="background:var(--card);border-radius:12px;padding:4px;margin-bottom:14px">${[
      ['an', '분석'],['grow','성장'],['heat','근육 지도'],
      ['st', '기록 통계'],
    ]
      .map(
        ([k, n]) =>
          `<button data-a="statMode" data-m="${k}" style="flex:1;border-radius:9px;font-weight:700;min-height:38px;${(ui.statMode || 'an') === k ? 'background:var(--card2);color:var(--ink)' : 'color:var(--mute)'}">${n}</button>`
      )
      .join('')}</div>`;
    if ((ui.statMode || 'an') === 'an') return seg + vAnalysis();
    if(ui.statMode==='grow')return seg+growth3();
    if(ui.statMode==='heat')return seg+heatView();return seg + vStats2();
  }
  function vStats2() {
    if (!S.workouts.length)
      return `<div class="empty">${I.chart}<p>운동을 몇 번 기록하면<br>1RM 추이와 볼륨이 그려져요.</p></div>`;
    const ids = trainedIds();
    if (!ids.includes(ui.statEx)) ui.statEx = ids[0];
    const ms = new Date();
    ms.setDate(1);
    ms.setHours(0, 0, 0, 0);
    const pts = e1Points(ui.statEx),
      best = pts.length ? Math.max(...pts.map(p => p.v)) : null;
    const ws = weekStart(),
      weeks = [];
    for (let i = 7; i >= 0; i--) {
      const s = ws - i * 7 * 864e5;
      weeks.push({
        s,
        v: S.workouts
          .filter(w => w.start >= s && w.start < s + 7 * 864e5)
          .reduce((a, w) => a + wVol(w), 0),
      });
    }
    const maxV = Math.max(1, ...weeks.map(w => w.v));
    const recs = ids
      .map(id => [id, bestE1(id)])
      .filter(r => r[1])
      .slice(0, 12);
    return `<div class="tiles"><div class="tile"><span class="mute small">총 운동</span><b>${S.workouts.length}회</b></div><div class="tile"><span class="mute small">이번 달</span><b>${S.workouts.filter(w => w.start >= ms.getTime()).length}회</b></div><div class="tile"><span class="mute small">누적 볼륨</span><b>${vol(S.workouts.reduce((a, w) => a + wVol(w), 0))}</b></div></div>
 <div class="card"><div class="row"><p class="h sp">추정 1RM</p><select id="statEx" style="background:var(--card2);border:0;border-radius:10px;padding:8px;max-width:60%">${ids.map(id => `<option value="${id}" ${id === ui.statEx ? 'selected' : ''}>${esc(exInfo(id).name)}</option>`).join('')}</select></div>
 ${best ? `<p class="big num">최고 ${fmtW(best)}${unit(ui.statEx)}</p>` : ''}${pts.length ? '<div class="chart"><svg id="e1svg"></svg></div>' : '<p class="mute small">이 운동은 아직 무게 기록이 없어요.</p>'}</div>
 <div class="card"><p class="h">주간 볼륨</p><div class="vbars">${weeks.map((w, i) => `<div><span class="num">${w.v ? (w.v / 1000).toFixed(1) : ''}</span><i class="${i === 7 ? 'now' : ''}" style="height:${(w.v / maxV) * 100}%"></i>${i === 7 ? '이번주' : new Date(w.s).getMonth() + 1 + '/' + new Date(w.s).getDate()}</div>`).join('')}</div><p class="mute small" style="margin:6px 0 0">단위: 톤</p></div>
 <div class="card"><p class="h" style="margin-bottom:6px">개인 최고 기록 (추정 1RM)</p>${recs.map(([id, b]) => `<div class="list-line"><span>${esc(exInfo(id).name)}</span><span class="num" style="color:var(--ink);font-weight:700">${fmtW(Math.round(b))}${unit(id)}</span></div>`).join('') || '<p class="mute small">무게 기록이 쌓이면 보여드려요.</p>'}</div>`;
  }
  function drawChart() {
    const s = $('#e1svg');
    if (!s) return;
    const pts = e1Points(ui.statEx);
    const W = s.clientWidth,
      H = s.clientHeight;
    if (!W) return;
    const l = 40,
      r = 12,
      t = 10,
      b = 24,
      vs = pts.map(p => p.v);
    let lo = Math.min(...vs),
      hi = Math.max(...vs);
    if (hi - lo < 5) {
      lo -= 5;
      hi += 5;
    }
    const x = i =>
        pts.length === 1
          ? (l + W - r) / 2
          : l + ((W - l - r) * i) / (pts.length - 1),
      y = v => t + (H - t - b) * (1 - (v - lo) / (hi - lo));
    const line = pts.map((p, i) => `${x(i)},${y(p.v)}`).join(' ');
    const fd = ts => {
      const d = new Date(ts);
      return `${d.getMonth() + 1}/${d.getDate()}`;
    };
    s.innerHTML = `<line x1="${l}" x2="${W - r}" y1="${y(hi)}" y2="${y(hi)}" stroke="#2a3150"/><line x1="${l}" x2="${W - r}" y1="${y(lo)}" y2="${y(lo)}" stroke="#2a3150"/>
 <text x="${l - 6}" y="${y(hi) + 4}" fill="#8d96b3" font-size="11" text-anchor="end">${Math.round(hi)}</text><text x="${l - 6}" y="${y(lo) + 4}" fill="#8d96b3" font-size="11" text-anchor="end">${Math.round(lo)}</text>
 <polyline points="${line}" fill="none" stroke="#3d7bff" stroke-width="2.5" stroke-linejoin="round"/>${pts.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.v)}" r="3.5" fill="#3d7bff"/>`).join('')}
 <text x="${x(0)}" y="${H - 6}" fill="#8d96b3" font-size="11" text-anchor="${pts.length === 1 ? 'middle' : 'start'}">${fd(pts[0].t)}</text>${pts.length > 1 ? `<text x="${x(pts.length - 1)}" y="${H - 6}" fill="#8d96b3" font-size="11" text-anchor="end">${fd(pts[pts.length - 1].t)}</text>` : ''}`;
  }
  new ResizeObserver(() => {
    if (ui.tab === 3) {
      drawChart();
      drawCombo();
    }
  }).observe(document.body);

  // ---------- 자세 가이드 (막대 인형 애니메이션 + 주의점) ----------
  const ST = {
    h: [60, 22],
    sh: [60, 34],
    hp: [60, 64],
    kn: [60, 87],
    an: [60, 110],
  };
  const SEAT = {
    h: [54, 30],
    sh: [54, 42],
    hp: [54, 72],
    kn: [76, 72],
    an: [76, 104],
  };
  const FRONT = {
    h: [60, 20],
    sh: [68, 32],
    hp: [65, 64],
    kn: [66, 87],
    an: [67, 110],
  };
  const BENCH = {
    h: [18, 73],
    sh: [30, 76],
    hp: [62, 78],
    kn: [82, 76],
    an: [88, 108],
  };
  const INC = {
    h: [22, 54],
    sh: [30, 62],
    hp: [56, 80],
    kn: [78, 76],
    an: [84, 108],
  };
  const ROWP = {
    h: [84, 54],
    sh: [74, 58],
    hp: [48, 72],
    kn: [64, 92],
    an: [60, 110],
  };
  const HANG = {
    wr: [60, 10],
    el: [60, 22],
    sh: [60, 34],
    h: [60, 27],
    hp: [60, 62],
    kn: [58, 84],
    an: [62, 104],
  };
  const X = (a, b) => ({ a, b: { ...a, ...b } });
  const POSE = {
    squat: {
      ...X(
        { ...ST, el: [50, 38], wr: [55, 31], bar: [60, 31] },
        {
          h: [64, 46],
          sh: [58, 55],
          hp: [42, 84],
          kn: [72, 88],
          el: [48, 58],
          wr: [53, 52],
          bar: [58, 52],
        }
      ),
    },
    frontSquat: {
      ...X(
        { ...ST, el: [70, 36], wr: [64, 32], bar: [64, 32] },
        {
          h: [62, 48],
          sh: [58, 56],
          hp: [44, 84],
          kn: [72, 88],
          el: [70, 58],
          wr: [64, 54],
          bar: [64, 54],
        }
      ),
    },
    deadlift: {
      ...X(
        {
          h: [74, 52],
          sh: [66, 58],
          hp: [46, 78],
          kn: [66, 92],
          an: [60, 110],
          el: [66, 78],
          wr: [66, 99],
          bar: [66, 101],
        },
        {
          h: [61, 24],
          sh: [60, 36],
          hp: [58, 64],
          kn: [60, 88],
          el: [60, 52],
          wr: [60, 66],
          bar: [60, 67],
        }
      ),
    },
    rackPull: {
      ...X(
        {
          h: [72, 42],
          sh: [64, 48],
          hp: [48, 68],
          kn: [62, 90],
          an: [60, 110],
          el: [64, 66],
          wr: [64, 82],
          bar: [64, 84],
        },
        {
          h: [61, 24],
          sh: [60, 36],
          hp: [58, 64],
          kn: [60, 88],
          el: [60, 52],
          wr: [60, 66],
          bar: [60, 67],
        }
      ),
      props: ['pins'],
    },
    rdl: {
      ...X(
        { ...ST, el: [60, 50], wr: [60, 64], bar: [60, 66] },
        {
          h: [80, 52],
          sh: [72, 56],
          hp: [44, 66],
          kn: [58, 88],
          el: [70, 72],
          wr: [68, 86],
          bar: [68, 88],
        }
      ),
    },
    bench: {
      ...X(
        { ...BENCH, el: [31, 62], wr: [32, 48], bar: [32, 48] },
        { el: [42, 82], wr: [36, 68], bar: [36, 68] }
      ),
      props: ['bench'],
    },
    incline: {
      ...X(
        { ...INC, el: [34, 47], wr: [38, 33], bar: [38, 33] },
        { el: [46, 66], wr: [40, 56], bar: [40, 56] }
      ),
      props: ['incline'],
    },
    ohp: {
      ...X(
        { ...ST, el: [68, 44], wr: [64, 32], bar: [63, 31] },
        { el: [61, 20], wr: [61, 6], bar: [61, 6] }
      ),
    },
    seatPress: {
      ...X(
        { ...SEAT, el: [62, 50], wr: [60, 38] },
        { el: [55, 26], wr: [55, 12] }
      ),
      props: ['seat'],
    },
    row: {
      ...X(
        { ...ROWP, el: [74, 74], wr: [74, 90], bar: [74, 92] },
        { el: [60, 66], wr: [70, 74], bar: [70, 76] }
      ),
    },
    pulldown: {
      ...X(
        {
          h: [58, 40],
          sh: [58, 52],
          hp: [58, 82],
          kn: [80, 80],
          an: [80, 106],
          el: [60, 34],
          wr: [60, 18],
        },
        { el: [68, 62], wr: [62, 46] }
      ),
      cable: [60, 0],
    },
    pullup: {
      ...X(HANG, {
        el: [72, 18],
        sh: [60, 24],
        h: [60, 14],
        hp: [60, 52],
        kn: [58, 74],
        an: [62, 94],
      }),
      props: ['pullbar'],
    },
    cableRow: {
      ...X(
        {
          h: [50, 42],
          sh: [52, 54],
          hp: [48, 86],
          kn: [70, 76],
          an: [90, 92],
          el: [68, 58],
          wr: [84, 60],
        },
        { el: [36, 62], wr: [54, 62] }
      ),
      cable: [118, 60],
    },
    curl: {
      ...X(
        { ...ST, el: [62, 52], wr: [63, 68], bar: [63, 70] },
        { wr: [56, 38], bar: [56, 38] }
      ),
    },
    cableCurl: {
      ...X({ ...ST, el: [62, 52], wr: [63, 68] }, { wr: [56, 38] }),
      cable: [72, 110],
    },
    overheadExt: {
      ...X({ ...ST, el: [64, 12], wr: [52, 26] }, { wr: [64, 0] }),
    },
    kickback: {
      ...X({ ...ROWP, el: [62, 60], wr: [66, 76] }, { wr: [46, 58] }),
    },
    benchDip: {
      ...X(
        {
          h: [44, 30],
          sh: [44, 42],
          hp: [44, 68],
          kn: [70, 70],
          an: [96, 104],
          el: [34, 52],
          wr: [34, 64],
        },
        { h: [46, 46], sh: [46, 58], hp: [46, 84], kn: [70, 80], el: [30, 58] }
      ),
      props: ['dipbox'],
      fd: 0,
    },
    wristCurl: {
      ...X({ ...SEAT, el: [62, 66], wr: [80, 74] }, { wr: [80, 66] }),
      props: ['seat'],
      fd: 0,
    },
    pushdown: {
      ...X({ ...ST, el: [62, 54], wr: [72, 44] }, { wr: [66, 74] }),
      cable: [76, 0],
    },
    skull: {
      ...X(
        { ...BENCH, el: [28, 60], wr: [30, 46], bar: [30, 46] },
        { wr: [16, 66], bar: [16, 66] }
      ),
      props: ['bench'],
    },
    lateral: {
      ...X(
        { ...FRONT, el: [71, 48], wr: [72, 62] },
        { el: [82, 34], wr: [96, 34] }
      ),
      mirror: 1,
    },
    fly: {
      ...X(
        { ...FRONT, el: [86, 36], wr: [98, 42] },
        { el: [76, 44], wr: [64, 50] }
      ),
      mirror: 1,
      cable: [118, 12],
    },
    rearDelt: {
      ...X(
        { ...ROWP, el: [74, 74], wr: [74, 88] },
        { el: [64, 60], wr: [56, 56] }
      ),
    },
    facePull: {
      ...X(
        { ...ST, el: [76, 32], wr: [92, 30] },
        { el: [54, 28], wr: [68, 24] }
      ),
      cable: [118, 28],
    },
    legPress: {
      ...X(
        {
          h: [16, 52],
          sh: [24, 62],
          hp: [42, 82],
          kn: [52, 58],
          an: [68, 70],
          el: [34, 74],
          wr: [44, 82],
        },
        { kn: [64, 68], an: [86, 56] }
      ),
      props: ['legpress'],
      fd: 0,
    },
    legPressCalf: {
      ...X(
        {
          h: [16, 52],
          sh: [24, 62],
          hp: [42, 82],
          kn: [64, 70],
          an: [84, 60],
          el: [34, 74],
          wr: [44, 82],
        },
        { an: [88, 56] }
      ),
      props: ['legpress'],
      fd: 0,
    },
    legPressGlute: {
      ...X(
        {
          h: [16, 52],
          sh: [24, 62],
          hp: [42, 82],
          kn: [46, 50],
          an: [70, 60],
          el: [34, 74],
          wr: [44, 82],
        },
        { kn: [60, 62], an: [90, 48] }
      ),
      props: ['legpress'],
      fd: 0,
    },
    legCurl: {
      ...X(
        {
          h: [18, 74],
          sh: [30, 78],
          hp: [62, 78],
          kn: [84, 79],
          an: [106, 79],
          el: [30, 90],
          wr: [20, 90],
        },
        { an: [92, 58] }
      ),
      props: ['prone'],
      fd: 0,
    },
    legExt: {
      ...X(
        {
          h: [54, 32],
          sh: [54, 44],
          hp: [54, 74],
          kn: [76, 74],
          an: [80, 100],
          el: [60, 60],
          wr: [64, 74],
        },
        { an: [102, 70] }
      ),
      props: ['seat'],
      fd: 0,
    },
    lunge: {
      ...X(
        {
          h: [60, 22],
          sh: [60, 34],
          hp: [60, 64],
          kn: [62, 87],
          an: [62, 110],
          kn2: [58, 87],
          an2: [58, 110],
          el: [60, 50],
          wr: [60, 64],
        },
        {
          h: [58, 40],
          sh: [58, 52],
          hp: [56, 80],
          kn: [76, 88],
          an: [78, 110],
          kn2: [44, 102],
          an2: [30, 108],
          el: [58, 66],
          wr: [58, 80],
        }
      ),
    },
    hipThrust: {
      ...X(
        {
          h: [22, 62],
          sh: [32, 68],
          hp: [56, 96],
          kn: [78, 82],
          an: [84, 108],
          el: [44, 82],
          wr: [56, 92],
          bar: [56, 92],
        },
        {
          hp: [60, 72],
          kn: [82, 74],
          el: [46, 70],
          wr: [60, 70],
          bar: [60, 70],
        }
      ),
      props: ['box'],
    },
    calf: {
      ...X(
        { ...ST, el: [60, 50], wr: [60, 64] },
        {
          h: [60, 16],
          sh: [60, 28],
          hp: [60, 58],
          kn: [60, 81],
          an: [60, 104],
          el: [60, 44],
          wr: [60, 58],
        }
      ),
      toe: 1,
    },
    dip: {
      ...X(
        {
          h: [60, 20],
          sh: [60, 32],
          el: [61, 42],
          wr: [62, 52],
          hp: [60, 62],
          kn: [56, 82],
          an: [66, 94],
        },
        {
          h: [64, 36],
          sh: [60, 48],
          el: [48, 44],
          hp: [58, 76],
          kn: [54, 96],
          an: [64, 106],
        }
      ),
      props: ['dipbar'],
      fd: 0,
    },
    pushup: {
      ...X(
        {
          h: [22, 62],
          sh: [32, 66],
          hp: [64, 78],
          kn: [84, 88],
          an: [104, 98],
          el: [32, 82],
          wr: [32, 100],
        },
        { h: [22, 84], sh: [32, 88], hp: [64, 93], kn: [84, 96], el: [44, 92] }
      ),
      fd: 0,
    },
    plank: {
      ...X(
        {
          h: [22, 76],
          sh: [32, 80],
          hp: [64, 84],
          kn: [84, 90],
          an: [104, 96],
          el: [32, 100],
          wr: [44, 100],
        },
        { hp: [64, 82] }
      ),
      fd: 0,
    },
    legRaise: {
      ...X(HANG, { kn: [80, 62], an: [102, 62] }),
      props: ['pullbar'],
      fd: 0,
    },
    crunch: {
      ...X(
        {
          h: [62, 40],
          sh: [60, 50],
          hp: [56, 80],
          kn: [60, 104],
          an: [38, 106],
          el: [66, 40],
          wr: [62, 34],
        },
        { h: [74, 70], sh: [68, 72], el: [76, 76], wr: [78, 64] }
      ),
      cable: [64, 0],
      fd: 0,
    },
    abSlide: {
      ...X(
        {
          h: [60, 70],
          sh: [56, 76],
          hp: [64, 84],
          kn: [70, 104],
          an: [92, 104],
          el: [52, 88],
          wr: [50, 100],
        },
        { h: [18, 86], sh: [28, 90], hp: [52, 96], el: [20, 98], wr: [14, 100] }
      ),
      slider: 1,
      fd: 0,
    },
    tuck: {
      ...X(
        {
          h: [22, 62],
          sh: [32, 66],
          hp: [64, 76],
          kn: [84, 88],
          an: [104, 98],
          el: [32, 82],
          wr: [32, 100],
        },
        { hp: [58, 70], kn: [50, 88], an: [72, 98] }
      ),
      slider: 1,
      fd: 0,
    },
    pecDeck: {
      ...X(
        { ...FRONT, el: [88, 34], wr: [96, 22] },
        { el: [74, 38], wr: [64, 24] }
      ),
      mirror: 1,
    },
    chestPress: {
      ...X(
        { ...SEAT, el: [44, 54], wr: [62, 48] },
        { el: [70, 48], wr: [88, 46] }
      ),
      props: ['seat'],
    },
    situp: {
      ...X(
        {
          h: [22, 96],
          sh: [32, 97],
          hp: [60, 100],
          kn: [76, 84],
          an: [92, 104],
          el: [26, 86],
          wr: [20, 92],
        },
        { h: [52, 62], sh: [54, 72], el: [44, 64], wr: [50, 60] }
      ),
      fd: 0,
    },
    decline: {
      ...X(
        {
          h: [16, 86],
          sh: [28, 84],
          hp: [58, 74],
          kn: [80, 68],
          an: [92, 78],
          el: [30, 70],
          wr: [32, 56],
        },
        { el: [42, 92], wr: [36, 78] }
      ),
      props: ['decline'],
      fd: 0,
    },
    abWheel: {
      ...X(
        {
          h: [60, 70],
          sh: [56, 76],
          hp: [64, 84],
          kn: [70, 104],
          an: [92, 104],
          el: [52, 88],
          wr: [50, 98],
        },
        { h: [18, 86], sh: [28, 90], hp: [52, 96], el: [20, 96], wr: [14, 98] }
      ),
      wheel: 1,
      fd: 0,
    },
  };
  const GUIDE = {
    squat: [
      'squat',
      'bar',
      '발은 어깨너비, 발끝은 살짝 바깥',
      '무릎은 발끝 방향으로, 안으로 모이지 않게',
      '허리는 중립, 뒤꿈치는 바닥에 붙이기',
    ],
    frontSquat: [
      'frontSquat',
      'bar',
      '팔꿈치를 높게 들어 바를 어깨 앞에 얹기',
      '상체를 최대한 세운 채 앉기',
      '뒤꿈치 붙이고 무릎은 발끝 방향',
    ],
    deadlift: [
      'deadlift',
      'bar',
      '바는 정강이에 붙여 수직으로 올리기',
      '등이 말리면 바로 멈추기',
      '바닥을 밀듯 시작해서 마지막에 엉덩이 펴기',
    ],
    sumoDeadlift: [
      'deadlift',
      'bar',
      '발은 넓게, 발끝과 무릎은 같은 방향',
      '바는 몸에 붙인 채 수직으로',
      '가슴 들고 등은 중립 유지',
    ],
    rackPull: [
      'rackPull',
      'bar',
      '바는 핀이나 블록 위, 무릎 바로 아래·위 높이에',
      '등은 중립, 견갑 고정한 채 엉덩이로 밀며 일어서기',
      '위에서 허리를 뒤로 젖히지 말고 엉덩이만 펴기',
    ],
    rdl: [
      'rdl',
      'bar',
      '무릎은 살짝만 굽혀서 고정',
      '엉덩이를 뒤로 빼며 내려가기',
      '햄스트링이 당기는 곳까지만, 등 말지 않기',
    ],
    bench: [
      'bench',
      'bar',
      '견갑골을 모으고 가슴 들기',
      '바는 가슴 아래쪽(명치 위)으로 내리기',
      '팔꿈치 45~70도, 발은 바닥에 단단히',
    ],
    cgBench: [
      'bench',
      'bar',
      '그립은 어깨너비',
      '팔꿈치를 몸통에 붙여서',
      '손목은 꺾이지 않게 세우기',
    ],
    dbBench: [
      'bench',
      'db',
      '덤벨을 가슴 옆 높이까지 내리기',
      '견갑골 고정, 어깨 들리지 않게',
      '위에서 덤벨끼리 부딪히지 않게',
    ],
    inclineBench: [
      'incline',
      'bar',
      '벤치 각도는 30~45도',
      '쇄골 아래 윗가슴으로 내리기',
      '어깨가 들리지 않게 견갑 고정',
    ],
    inclineDbPress: [
      'incline',
      'db',
      '벤치 각도는 30~45도',
      '덤벨을 윗가슴 옆까지 내리기',
      '견갑 고정, 손목은 세우기',
    ],
    machineIncline: [
      'incline',
      'handle',
      '손잡이 높이가 윗가슴에 오게 의자 맞추기',
      '등을 패드에 붙이고 견갑 모으기',
      '팔꿈치 완전히 잠그지 않기',
    ],
    ohp: [
      'ohp',
      'bar',
      '엉덩이·복부 조이고 허리 젖히지 않기',
      '바는 얼굴 가까이 수직으로, 머리는 살짝 뒤로',
      '위에서는 귀 옆까지 밀어 잠그기',
    ],
    dbShoulderPress: [
      'seatPress',
      'db',
      '등을 등받이에 붙이기',
      '덤벨은 귀 높이까지 내리기',
      '위에서 팔꿈치 완전히 잠그지 않기',
    ],
    machineShoulderPress: [
      'seatPress',
      'handle',
      '손잡이가 어깨 높이에 오게 의자 맞추기',
      '등과 허리를 패드에 붙인 채',
      '팔꿈치는 살짝 앞쪽, 반동 없이',
    ],
    row: [
      'row',
      'bar',
      '상체는 45도 정도, 등은 중립',
      '바를 배꼽 쪽으로 당기기',
      '몸 반동 쓰지 않기',
    ],
    dbRow: [
      'row',
      'db',
      '한 손과 무릎을 벤치에 지지',
      '덤벨을 골반 쪽으로 당기기',
      '몸통이 돌아가지 않게',
    ],
    pullup: [
      'pullup',
      '',
      '어깨를 먼저 내리고 시작',
      '턱이 바 위로 올라오게',
      '반동 없이 천천히 내려오기',
    ],
    chinup: [
      'pullup',
      '',
      '손바닥이 나를 보게 어깨너비 그립',
      '가슴을 바 쪽으로 당기기',
      '끝까지 내려와 팔 펴기',
    ],
    latpulldown: [
      'pulldown',
      'handle',
      '가슴을 들고 상체는 살짝만 뒤로',
      '바를 쇄골 쪽으로 당기기',
      '손보다 팔꿈치를 아래로 당기는 느낌',
    ],
    cableRow: [
      'cableRow',
      'handle',
      '허리는 세운 채 고정',
      '견갑골을 모으며 배꼽 쪽으로',
      '몸을 앞뒤로 흔들지 않기',
    ],
    dip: [
      'dip',
      '',
      '어깨가 귀 쪽으로 올라가지 않게',
      '팔꿈치 90도 정도까지 내려가기',
      '가슴 위주면 상체를 살짝 숙이기',
    ],
    cableFly: [
      'fly',
      'handle',
      '팔꿈치는 살짝 굽혀 고정',
      '가슴 앞에서 모으며 1초 수축',
      '어깨가 앞으로 말리지 않게',
    ],
    pushup: [
      'pushup',
      '',
      '머리부터 발까지 일직선',
      '가슴이 바닥 가까이 올 때까지',
      '팔꿈치는 45도 정도',
    ],
    legPress: [
      'legPress',
      '',
      '발은 발판 아래쪽에 골반 너비로 좁게',
      '무릎을 발끝 방향으로 깊게 굽히기',
      '허리·엉덩이가 패드에서 뜨지 않게, 위에서 무릎 잠그지 않기',
    ],
    legPressWide: [
      'legPressGlute',
      '',
      '발은 발판 가운데, 어깨너비의 1.5배로 넓게, 발끝 45도 바깥',
      '무릎은 발끝 방향으로 벌리며 내리기',
      '안쪽 허벅지가 늘어나는 느낌까지만, 엉덩이 들리지 않게',
    ],
    legPressSingle: [
      'legPress',
      '',
      '한 발은 발판 가운데, 다른 발은 바닥이나 발판 아래',
      '약한 쪽 다리부터, 같은 횟수로 양쪽',
      '골반이 돌아가지 않게, 무게는 양발의 절반보다 가볍게',
    ],
    legPressCalf: [
      'legPressCalf',
      '',
      '발 앞쪽(볼)만 발판 아래 끝에 걸치기',
      '무릎은 펴되 잠그지 않고, 발목으로만 밀기',
      '끝까지 밀어 1초, 끝까지 내려 스트레칭',
    ],
    legPressGlute: [
      'legPressGlute',
      '',
      '발은 발판 위쪽에 어깨너비보다 넓게, 발끝 살짝 바깥',
      '발뒤꿈치로 밀어내기',
      '무릎을 가슴 쪽으로 깊게 내리되 엉덩이가 패드에서 뜨지 않게',
    ],
    legCurl: [
      'legCurl',
      '',
      '엉덩이가 들리지 않게',
      '올릴 때 1초 수축, 천천히 내리기',
      '발목은 당긴 상태 유지',
    ],
    legExt: [
      'legExt',
      '',
      '무릎 관절을 기계 축에 맞추기',
      '위에서 1초 버티기',
      '반동 없이 천천히 내리기',
    ],
    lunge: [
      'lunge',
      'db',
      '앞무릎은 발끝 방향',
      '상체는 세운 채 수직으로 내려가기',
      '뒷무릎이 바닥 가까이 올 때까지',
    ],
    hipThrust: [
      'hipThrust',
      'bar',
      '날개뼈 아래를 벤치에 걸치기',
      '위에서 엉덩이 조이고 갈비뼈 내리기',
      '허리를 꺾어서 올리지 않기',
    ],
    calfRaise: [
      'calf',
      '',
      '끝까지 올라가서 1초 버티기',
      '끝까지 내려가 종아리 늘리기',
      '반동 쓰지 않기',
    ],
    lateralRaise: [
      'lateral',
      'db',
      '팔꿈치는 살짝 굽히기',
      '어깨 높이까지만 올리기',
      '승모가 들리지 않게, 가벼운 무게로',
    ],
    machineLateral: [
      'lateral',
      'handle',
      '어깨 관절을 기계 축에 맞추기',
      '어깨 높이까지만',
      '승모로 들지 않게 천천히',
    ],
    rearDelt: [
      'rearDelt',
      'db',
      '상체를 숙이고 등은 중립',
      '팔을 옆으로 벌려 뒷어깨로 들기',
      '승모로 당기지 않기',
    ],
    facePull: [
      'facePull',
      'handle',
      '로프를 얼굴 쪽으로 당기기',
      '팔꿈치는 높게, 손은 귀 옆',
      '끝에서 어깨를 뒤로 돌리기',
    ],
    bbCurl: [
      'curl',
      'bar',
      '팔꿈치는 옆구리에 고정',
      '몸 반동 쓰지 않기',
      '내릴 때 천천히 끝까지',
    ],
    dbCurl: [
      'curl',
      'db',
      '팔꿈치는 옆구리에 고정',
      '올리면서 손바닥을 위로 돌리기',
      '내릴 때 천천히 끝까지',
    ],
    hammerCurl: [
      'curl',
      'db',
      '손바닥이 서로 마주 보게',
      '팔꿈치 고정, 반동 없이',
      '천천히 내리기',
    ],
    ezCurl: [
      'curl',
      'bar',
      '손목이 편한 각도로 EZ바 안쪽 굴곡 잡기',
      '팔꿈치는 옆구리에 고정',
      '반동 없이 천천히 내리기',
    ],
    preacherCurl: [
      'curl',
      'bar',
      '겨드랑이를 패드 위쪽에 바짝 붙이기',
      '끝까지 내리되 팔꿈치를 완전히 펴서 튕기지 않기',
      '올릴 때 어깨가 들리지 않게',
    ],
    inclineDbCurl: [
      'curl',
      'db',
      '벤치 45~60도, 팔은 몸 뒤로 자연스럽게 늘어뜨리기',
      '팔꿈치 위치 고정한 채 올리기',
      '이두가 늘어나는 느낌까지 천천히 내리기',
    ],
    concentrationCurl: [
      'curl',
      'db',
      '앉아서 팔꿈치를 허벅지 안쪽에 고정',
      '위에서 1초 쥐어짜기',
      '상체로 당기지 않기',
    ],
    cableCurl: [
      'cableCurl',
      'handle',
      '케이블을 가장 낮은 위치에',
      '팔꿈치 옆구리 고정, 몸 반동 없이',
      '내릴 때도 장력 유지',
    ],
    ropePushdown: [
      'pushdown',
      'handle',
      '로프를 잡고 팔꿈치 옆구리 고정',
      '아래에서 로프를 양옆으로 벌리며 끝까지 펴기',
      '상체를 숙여 체중 싣지 않기',
    ],
    overheadExt: [
      'overheadExt',
      'db',
      '덤벨 하나를 두 손으로 머리 위에',
      '팔꿈치가 벌어지지 않게 귀 옆에 고정',
      '머리 뒤로 깊게 내렸다가 끝까지 펴기',
    ],
    kickback: [
      'kickback',
      'db',
      '상체를 숙이고 위팔은 바닥과 평행하게 고정',
      '팔꿈치만 펴서 뒤로 차기',
      '끝에서 1초 수축, 가벼운 무게로',
    ],
    benchDip: [
      'benchDip',
      '',
      '벤치 끝에 손 짚고 엉덩이는 벤치 가까이',
      '팔꿈치는 뒤로, 90도까지만 내리기',
      '어깨가 아프면 바로 멈추기',
    ],
    machineDip: [
      'dip',
      'handle',
      '등을 패드에 붙이고 손잡이를 아래로 누르기',
      '팔꿈치는 몸 쪽으로 모으기',
      '위에서 팔꿈치 완전히 잠그지 않기',
    ],
    wristCurl: [
      'wristCurl',
      'db',
      '팔뚝을 허벅지나 벤치에 올리고 손목만 내밀기',
      '손목만 움직여 올리기',
      '가벼운 무게로 반복 많이',
    ],
    pushdown: [
      'pushdown',
      'handle',
      '팔꿈치는 옆구리에 고정',
      '끝까지 펴서 1초 수축',
      '상체로 눌러 체중 싣지 않기',
    ],
    skullCrusher: [
      'skull',
      'bar',
      '팔꿈치가 바깥으로 벌어지지 않게',
      '이마 위쪽으로 천천히 내리기',
      '팔꿈치 위치는 고정',
    ],
    plank: [
      'plank',
      '',
      '머리부터 발까지 일직선',
      '엉덩이가 처지거나 들리지 않게',
      '복부와 엉덩이 조이고 숨 쉬기',
    ],
    hangingLegRaise: [
      'legRaise',
      '',
      '몸 흔들지 않기',
      '골반을 말아 올리는 느낌으로',
      '천천히 내리기',
    ],
    cableCrunch: [
      'crunch',
      'handle',
      '엉덩이는 고정, 복부로 몸 말기',
      '팔로 당기지 않기',
      '끝에서 1초 수축',
    ],
    abSlider: [
      'abSlide',
      '',
      '손 아래 슬라이더(없으면 수건)를 앞으로 밀기',
      '허리가 처지지 않게 복부에 힘 주기',
      '처음엔 짧게, 갈 수 있는 만큼만',
    ],
    sliderTuck: [
      'tuck',
      '',
      '발 아래 슬라이더, 어깨는 손목 바로 위',
      '무릎을 가슴 쪽으로 당기며 복부 말기',
      '엉덩이가 너무 높이 들리지 않게',
    ],
    pecDeck: [
      'pecDeck',
      'handle',
      '손잡이가 가슴 높이에 오게 의자 맞추기',
      '등을 패드에 붙이고 팔꿈치는 살짝 굽혀 고정',
      '가슴 앞에서 모으며 1초 수축, 벌릴 땐 천천히',
    ],
    machineBench: [
      'chestPress',
      'handle',
      '손잡이가 가슴 중간 높이에 오게 의자 맞추기',
      '등을 패드에 붙이고 견갑골 모으기',
      '팔꿈치 완전히 잠그지 않고 천천히 돌아오기',
    ],
    situp: [
      'situp',
      '',
      '발은 고정하고 무릎은 90도 정도',
      '목을 당기지 말고 배로 상체 말아 올리기',
      '내려갈 때도 천천히, 반동 없이',
    ],
    machineDecline: [
      'decline',
      'handle',
      '허벅지 패드에 다리를 단단히 고정',
      '손잡이는 가슴 아래쪽 라인에서 밀기',
      '어깨가 들리지 않게 견갑 고정',
    ],
    abWheel: [
      'abWheel',
      '',
      '복부에 힘 줘서 허리 처지지 않게',
      '갈 수 있는 만큼만 굴리기',
      '복부 힘으로 돌아오기',
    ],
  };
  const lerp = (a, b, t) => a + (b - a) * t;
  function figSVG(pat, eq, t) {
    const P = POSE[pat];
    if (!P) return '';
    const q = {};
    for (const k in P.a) {
      const A = P.a[k],
        B = P.b[k] || A;
      q[k] = [lerp(A[0], B[0], t), lerp(A[1], B[1], t)];
    }
    const L = (p1, p2, w, c) =>
      p1 && p2
        ? `<line x1="${p1[0].toFixed(1)}" y1="${p1[1].toFixed(1)}" x2="${p2[0].toFixed(1)}" y2="${p2[1].toFixed(1)}" stroke="${c || '#eef1f8'}" stroke-width="${w}" stroke-linecap="round"/>`
        : '';
    const M = p => p && [120 - p[0], p[1]];
    let o = '';
    const fd = P.fd ?? 1;
    const pr = P.props || [];
    if (pr.includes('bench'))
      o +=
        '<rect x="10" y="80" width="66" height="6" rx="2" fill="#2a3150"/><rect x="20" y="86" width="4" height="24" fill="#2a3150"/><rect x="62" y="86" width="4" height="24" fill="#2a3150"/>';
    if (pr.includes('incline'))
      o +=
        '<path d="M14 54 L56 84 L72 84" stroke="#2a3150" stroke-width="6" fill="none" stroke-linecap="round"/><rect x="52" y="86" width="4" height="24" fill="#2a3150"/>';
    if (pr.includes('seat'))
      o +=
        '<path d="M48 36 L48 76 L72 76" stroke="#2a3150" stroke-width="6" fill="none" stroke-linecap="round"/><rect x="56" y="78" width="4" height="32" fill="#2a3150"/>';
    if (pr.includes('legpress'))
      o +=
        '<path d="M10 46 L32 88 L52 88" stroke="#2a3150" stroke-width="6" fill="none" stroke-linecap="round"/>';
    if (pr.includes('prone'))
      o += '<rect x="12" y="84" width="84" height="6" rx="2" fill="#2a3150"/>';
    if (pr.includes('box'))
      o += '<rect x="12" y="66" width="20" height="44" rx="3" fill="#2a3150"/>';
    if (pr.includes('decline'))
      o +=
        '<path d="M10 92 L62 76" stroke="#2a3150" stroke-width="6" stroke-linecap="round"/><rect x="40" y="84" width="4" height="26" fill="#2a3150"/>';
    if (pr.includes('dipbox'))
      o += '<rect x="16" y="64" width="20" height="46" rx="3" fill="#2a3150"/>';
    if (pr.includes('pins'))
      o +=
        '<rect x="74" y="92" width="6" height="19" fill="#2a3150"/><line x1="52" y1="92" x2="84" y2="92" stroke="#8d96b3" stroke-width="3" stroke-linecap="round"/>';
    if (pr.includes('pullbar'))
      o +=
        '<line x1="36" y1="10" x2="84" y2="10" stroke="#8d96b3" stroke-width="3" stroke-linecap="round"/>';
    if (pr.includes('dipbar'))
      o +=
        '<line x1="52" y1="53" x2="80" y2="53" stroke="#8d96b3" stroke-width="3" stroke-linecap="round"/><line x1="76" y1="53" x2="76" y2="110" stroke="#8d96b3" stroke-width="2"/>';
    o +=
      '<line x1="4" y1="111" x2="116" y2="111" stroke="#2a3150" stroke-width="2"/>';
    if (P.cable) {
      o += L(P.cable, q.wr, 1.2, '#8d96b3');
      if (P.mirror) o += L(M(P.cable), M(q.wr), 1.2, '#8d96b3');
    }
    if (P.mirror) {
      o +=
        L(M(q.el), M(q.wr), 4, '#8d96b3') +
        L(M(q.sh), M(q.el), 4, '#8d96b3') +
        L(M(q.hp), M(q.kn), 4.5, '#8d96b3') +
        L(M(q.kn), M(q.an), 4.5, '#8d96b3') +
        L(q.sh, M(q.sh), 5) +
        L(q.hp, M(q.hp), 5);
    }
    if (q.kn2)
      o +=
        L(q.hp, q.kn2, 4.5, '#8d96b3') +
        L(q.kn2, q.an2, 4.5, '#8d96b3') +
        L(q.an2, [q.an2[0] + 7, q.an2[1]], 3, '#8d96b3');
    const neck = [lerp(q.sh[0], q.h[0], 0.35), lerp(q.sh[1], q.h[1], 0.35)];
    const s0 = P.mirror ? [60, q.sh[1]] : q.sh;
    o +=
      L(s0, P.mirror ? [60, q.hp[1]] : q.hp, 5) +
      L(s0, P.mirror ? [60, lerp(q.sh[1], q.h[1], 0.35)] : neck, 4) +
      L(q.hp, q.kn, 4.5) +
      L(q.kn, q.an, 4.5);
    if (fd)
      o += L(q.an, [q.an[0] + (P.toe ? 8 : 7), P.toe ? 111 : q.an[1]], 3.5);
    o +=
      L(q.sh, q.el, 4) +
      L(q.el, q.wr, 4) +
      `<circle cx="${q.h[0].toFixed(1)}" cy="${q.h[1].toFixed(1)}" r="6.5" fill="#eef1f8"/>`;
    const at = q.bar || q.wr,
      acc = '#3d7bff';
    if (eq === 'bar' && at)
      o += `<circle cx="${at[0].toFixed(1)}" cy="${at[1].toFixed(1)}" r="8.5" fill="none" stroke="${acc}" stroke-width="3"/><circle cx="${at[0].toFixed(1)}" cy="${at[1].toFixed(1)}" r="2" fill="${acc}"/>`;
    if (eq === 'db' && q.wr) {
      const d = w =>
        `<rect x="${(w[0] - 6).toFixed(1)}" y="${(w[1] - 2.5).toFixed(1)}" width="12" height="5" rx="2" fill="${acc}"/>`;
      o += d(q.wr);
      if (P.mirror) o += d(M(q.wr));
      if (q.wr2) o += d(q.wr2);
    }
    if (eq === 'handle' && q.wr) {
      o += `<circle cx="${q.wr[0].toFixed(1)}" cy="${q.wr[1].toFixed(1)}" r="3.2" fill="${acc}"/>`;
      if (P.mirror) {
        const m = M(q.wr);
        o += `<circle cx="${m[0].toFixed(1)}" cy="${m[1].toFixed(1)}" r="3.2" fill="${acc}"/>`;
      }
    }
    if (P.slider) {
      const w = pat === 'tuck' ? q.an : q.wr;
      o += `<rect x="${(w[0] - 7).toFixed(1)}" y="${(w[1] + 1).toFixed(1)}" width="14" height="4" rx="2" fill="#3d7bff"/>`;
    }
    if (P.wheel)
      o += `<circle cx="${q.wr[0].toFixed(1)}" cy="${(q.wr[1] + 5).toFixed(1)}" r="6" fill="none" stroke="${acc}" stroke-width="3"/>`;
    if (pr.includes('legpress')) {
      const a = q.an;
      o += `<line x1="${(a[0] - 5).toFixed(1)}" y1="${(a[1] - 10).toFixed(1)}" x2="${(a[0] + 5).toFixed(1)}" y2="${(a[1] + 10).toFixed(1)}" stroke="${acc}" stroke-width="4" stroke-linecap="round"/>`;
    }
    return o;
  }
  const reduceMotion = (() => {
    try {
      return matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (e) {
      return false;
    }
  })();
  let lastFrame = 0;
  function animateFigs(ts) {
    requestAnimationFrame(animateFigs);
    if (!ui.wkOpen || ts - lastFrame < 33) return;
    lastFrame = ts;
    const P = 2600,
      ph = (ts % P) / P,
      u = ph < 0.5 ? ph * 2 : 2 - ph * 2,
      c = Math.min(1, Math.max(0, (u - 0.12) / 0.76)),
      t = reduceMotion ? 1 : (1 - Math.cos(Math.PI * c)) / 2;
    document.querySelectorAll('#wk svg.fig').forEach(s => {
      s.innerHTML = figSVG(s.dataset.p, s.dataset.q, t);
    });
  }
  requestAnimationFrame(animateFigs);
  const extraMoves={"cablePress":{"tip":"가슴 높이에서 손잡이를 앞으로 밀고 천천히 돌아와요.","alias":"케이블 프레스"},"kneePush":{"tip":"무릎부터 어깨까지 일직선을 유지하며 가슴을 내려요.","alias":"니 푸쉬업 팔굽혀펴기"},"widePush":{"tip":"손을 어깨보다 조금 넓게 놓고 몸통을 함께 내려요.","alias":"와이드 푸쉬업 팔굽혀펴기"},"armPull":{"tip":"팔꿈치 각도를 유지하고 위쪽 손잡이를 허벅지 쪽으로 당겨요.","alias":"스트레이트 암 풀다운 암풀다운"},"oneCableRow":{"tip":"몸통을 고정하고 팔꿈치를 뒤로 당겨요. 양쪽을 마치면 한 세트예요.","alias":"한팔 케이블로우"},"snowAngel":{"tip":"엎드려 팔을 살짝 들고 옆구리에서 머리 쪽으로 천천히 쓸어 올려요.","alias":"스노우엔젤"},"barBridge":{"tip":"바닥에 누워 골반 위에 바를 놓고 발로 바닥을 밀며 엉덩이를 들어요.","alias":"힙브릿지 글루트브릿지"},"airSquat":{"tip":"발바닥을 바닥에 붙이고 무릎을 발끝 방향으로 굽혔다 펴요.","alias":"에어 스쿼트"},"reverseLunge":{"tip":"한 발씩 뒤로 내딛고 앞발로 밀어 돌아와요. 횟수는 한쪽 기준이에요.","alias":"백 런지"},"cableSide":{"tip":"낮은 케이블을 한 손으로 잡고 팔을 옆으로 들어요. 횟수는 한쪽 기준이에요.","alias":"케이블 사레레 사이드 레터럴 레이즈"},"cableFront":{"tip":"낮은 손잡이를 몸 앞에서 어깨 높이까지 올리고 천천히 내려요.","alias":"프론트레이즈"},"pikePush":{"tip":"엉덩이를 높여 몸을 접고 팔꿈치를 굽혀 머리를 양손 사이로 낮춰요.","alias":"파이크 푸쉬업"},"oneCurl":{"tip":"팔꿈치를 옆구리에 붙이고 한 손씩 당겨요. 횟수는 한쪽 기준이에요.","alias":"한팔 케이블컬"},"diamondPush":{"tip":"양손을 가슴 아래 가까이 놓고 팔꿈치를 몸 옆으로 굽혔다 펴요.","alias":"다이아몬드 푸쉬업 좁은 팔굽혀펴기"},"reverseCurl":{"tip":"손등이 위로 향하게 바를 잡고 손목을 곧게 유지하며 팔꿈치를 굽혀요.","alias":"역그립 컬"},"woodChop":{"tip":"높은 손잡이를 양손으로 잡고 반대쪽 골반으로 당겨요. 횟수는 한쪽 기준이에요.","alias":"우드촙"},"deadBug":{"tip":"누워서 반대쪽 팔과 다리를 번갈아 뻗어요. 횟수는 한쪽 기준이에요.","alias":"데드 버그"},"reverseCrunch":{"tip":"누운 채 무릎을 굽히고 골반을 살짝 말아 올렸다 내려요.","alias":"하복부"}};
  function guideHTML(exId) {
    const g = GUIDE[exId];
    if(S.guide!==false&&extraMoves[exId]?.tip)return {fig:'',tips:'<ul class="tips"><li>'+esc(extraMoves[exId].tip)+'</li><li>'+(exInfo(exId).start===0&&TARGET[exId].startsWith('맨몸')?'맨몸은 0kg으로 두고 횟수를 기록하세요.':'첫 기록은 사용한 중량을 '+unit(exId)+' 단위로 입력하세요.')+'</li></ul>'};
    if (!g || S.guide === false) return { fig: '', tips: '' };
    return {
      fig: `<svg class="fig" viewBox="0 0 120 120" data-p="${g[0]}" data-q="${g[1]}" role="img" aria-label="${esc(exInfo(exId).name)} 자세 그림">${figSVG(g[0], g[1], 0)}</svg>`,
      tips: `<ul class="tips">${g
        .slice(2)
        .map(x => `<li>${esc(x)}</li>`)
        .join('')}</ul>`,
    };
  }

  // ---------- 운동 화면 ----------
  function renderWk() {
    const w = S.active,
      el = $('#wk');
    if (!w || !ui.wkOpen) {
      el.classList.remove('open');
      $('#rest').classList.remove('on');
      return;
    }
    el.classList.add('open');
    const st = el.scrollTop;
    el.innerHTML = `<div class="wkbar"><button class="icon" data-a="wkMin" aria-label="내리기">${I.down}</button><div class="t">${esc(w.title)}</div><button class="done" data-a="wkFinish">완료</button></div>
 <div class="wkbody"><div class="tiles"><div class="tile"><span class="mute small">시간</span><b data-clock>${clockText(w)}</b></div><div class="tile"><span class="mute small">볼륨</span><b id="wvol">${vol(wVol(w))}</b></div><div class="tile"><span class="mute small">세트</span><b id="wsets">${wSets(w)}</b></div></div>
 ${started(w)?'<button class="btn" data-a="pauseSession" style="margin:8px 0 14px;color:var(--acc)">'+(w.pausedAt?'▶ 운동 재개':'Ⅱ 일시정지')+'</button>':''}
 ${w.exercises.map((e, ei) => exCard(e, ei)).join('')}
 <button class="btn" data-a="addEx" style="margin-bottom:10px">+ 운동 추가</button><button class="btn ghost" data-a="wkCancel">운동 취소</button></div>`;
    el.scrollTop = st;
    updateRest();
  }
  function occ(e) {
    let n = 0;
    for (const x of S.active.exercises) {
      if (x.id === e.id) return n;
      if (x.ex === e.ex) n++;
    }
    return 0;
  }
  function exCard(e, ei) {
    const info = exInfo(e.ex),
      prev = lastSets(e.ex, occ(e));
    let wi = 0;
    const gd = guideHTML(e.ex);
    return `<div class="card"><div class="row" style="align-items:flex-start"><div class="sp"><p class="h">${esc(info.name)}</p><span class="mute small">${info.muscle}${TARGET[e.ex] ? ' · ' + TARGET[e.ex] : ''}</span>${gd.tips}</div>${gd.fig}<button class="icon" data-a="menu" data-e="${ei}" aria-label="메뉴" style="font-size:22px;color:var(--mute)">⋯</button></div>
 ${ui.menu === e.id ? `<div class="menu">${info.barbell ? `<button data-a="warm" data-e="${ei}">워밍업 세트 추가</button><button data-a="plates" data-e="${ei}">원판 계산기</button>` : ''}<button data-a="swapEx" data-e="${ei}">대체 운동 찾기</button><button data-a="delEx" data-e="${ei}" style="color:var(--bad)">운동 삭제</button></div>` : ''}
 ${e.from4?'<p class="small mute">'+esc(exInfo(e.from4).name)+' 대체 · 이번 운동만</p>':''}<div class="sethead"><span>세트</span><span>지난번</span><span>${unit(e.ex)}</span><span>회</span><span>✓</span></div>
 ${e.sets
   .map((s, si) => {
     const lab = s.warm ? 'W' : String(++wi),
       pv =
         !s.warm && prev[wi - 1]
           ? `${fmtW(prev[wi - 1].w)}×${prev[wi - 1].r}`
           : '–';
     return `<div class="set ${s.done ? 'done' : ''}"><span class="lab ${s.warm ? 'w' : ''}">${lab}</span><span class="prev num">${pv}</span>
  <input inputmode="decimal" value="${fmtW(s.w)}" data-f="w" data-e="${ei}" data-s="${si}" aria-label="무게">
  <input inputmode="numeric" class="${s.amrap ? 'amrap' : ''}" value="${s.r}" data-f="r" data-e="${ei}" data-s="${si}" aria-label="횟수${s.amrap ? ' (최대 반복)' : ''}">
  <button class="chk" data-a="toggle" data-e="${ei}" data-s="${si}" aria-label="완료">${I.check}</button></div>`;
   })
   .join('')}
 <div class="cardacts"><button data-a="addSet" data-e="${ei}">+ 세트 추가</button><span class="sp"></span>${e.sets.length > 1 ? `<button class="red" data-a="delSet" data-e="${ei}">− 세트 삭제</button>` : ''}</div></div>`;
  }
  function startWorkout(w) {
    if (S.active) {
      ask(
        '진행 중인 운동이 있어요',
        '새로 시작하면 진행 중인 기록은 사라져요.',
        [
          ['이어하기', () => openWk()],
          [
            '버리고 새로 시작',
            () => {
              stopRest();
              begin(w);
            },
            'bad',
          ],
        ]
      );
      return;
    }
    begin(w);
  }
  function begin(w) {
    w.start = Date.now();
    if(todayCheck())w.check4=todayCheck().slice();else delete w.check4;
    S.active = w;
    saveState(true);
    openWk();
    render();
  }
  let wakeLock = null;
  function openWk() {
    ui.wkOpen = true;
    renderWk();
    try {
      navigator.wakeLock &&
        navigator.wakeLock
          .request('screen')
          .then(l => (wakeLock = l))
          .catch(() => {});
    } catch (e) {}
  }
  function closeWk() {
    ui.wkOpen = false;
    ui.menu = null;
    renderWk();
    render();
    try {
      wakeLock && wakeLock.release();
      wakeLock = null;
    } catch (e) {}
  }
  function confirmFinish(w){
    const done=wSets(w),total=w.exercises.reduce((n,e)=>n+workSets(e).length,0);
    if(!done){toast('본 세트를 한 개 이상 체크해 주세요');return}
    const linked=!w.revising&&w.pid&&w.pid===S.program?.pid&&w.day!=null;
    const summary=done+' / '+total+'세트 완료 · '+Math.round(done/total*100)+'%';
    const choices=linked&&done<total?
      [['현재 Day 유지 · 기록만 저장',()=>finish(false)],['다음 Day로 진행',()=>finish(true),'soft']]:
      [['완료',()=>finish(true)]];
    choices.push(['잠시 닫기',closeWk,'soft']);
    ask(summary,w.revising?'해당 기록만 갱신해요. 현재 프로그램 진도는 유지돼요.':
      linked&&done<total?'체크한 세트만 저장해요. 현재 Day를 유지하면 중량도 바뀌지 않아요.':'체크한 세트만 저장해요.',choices);
  }
  function finish(advance=true) {
    const w=S.active;
    if(stale||!w||!wSets(w))return;
    if(w.revising&&!S.workouts.some(x=>x.id===w.id)){toast('먼저 휴지통에서 원본을 복구해 주세요');return}
    checkpoint('운동 저장 전');
    stopRest();
    const duration=elapsed(w);
    w.end=w.revising?w.start+duration:Date.now();
    w.durationMs=duration;
    delete w.pausedMs;delete w.pausedAt;delete w.segmentStart;delete w.carried;
    const plan=clone(w.exercises);
    progMsg=[];accUp=0;
    if(!w.revising&&advance){applyProgression(w);freeNext(w)}
    if(w.revising)S.workouts=S.workouts.filter(x=>x.id!==w.id);
    delete w.revising;
    delete w.progBefore;
    w.plan=plan;
    w.exercises = w.exercises
      .map(e => ({ ...e, sets: e.sets.filter(s => s.done) }))
      .filter(e => e.sets.length);
    if (w.exercises.length) {
      S.workouts.unshift(w);
      sortHistory();
      S.active=null;
      w.progressNotes=[...progMsg,...(accUp?['보조 운동 '+accUp+'종 상향']:[])];
      ui.filterDate=null;ui.allDates=false;ui.monthOffset=0;
      saveWorkout(w);
      showReport(w);
      {
        const m = progMsg.slice();
        if (accUp) m.push(`보조 운동 ${accUp}개 다음엔 증량`);
        toast(!localOK?'저장 실패 · 설정에서 파일로 백업하세요':m.length ? '저장 완료 · ' + m.join(', ') : '운동을 저장했어요');
      }
    } else toast('체크한 세트가 없어 저장하지 않았어요');
    S.active = null;
    saveState(true);
    closeWk();
  }
function reference4(id){
 for(const w of S.workouts){
 const sets=w.exercises.filter(e=>e.ex===id).flatMap(workSets).filter(s=>s.done&&s.r>0&&Number.isFinite(+s.w)&&s.w>=0);
 if(sets.length)return {weight:+sets[0].w,n:sets[0].r,date:localDate(w.start)};
 }
 return null;
}
function options4(e){
 const patterns=['bench dbBench machineBench inclineBench inclineDbPress machineIncline machineDecline pushup dip kneePush widePush cablePress','cableFly pecDeck','deadlift sumoDeadlift rackPull rdl','row cableRow dbRow oneCableRow','pullup chinup latpulldown armPull','squat frontSquat legPress legPressSingle legPressWide lunge airSquat reverseLunge','hipThrust legPressGlute barBridge','calfRaise legPressCalf','ohp dbShoulderPress pikePush machineShoulderPress','machineLateral lateralRaise cableSide','rearDelt facePull','pushdown ropePushdown overheadExt skullCrusher kickback benchDip machineDip cgBench diamondPush','abWheel abSlider','cableCrunch reverseCrunch situp hangingLegRaise sliderTuck'].map(s=>s.split(' '));
 const family=patterns.find(a=>a.includes(e.ex))||[],used=new Set(S.active.exercises.map(x=>x.ex));
 return allEx().filter(x=>!used.has(x.id)&&(family.includes(x.id)||regionFor(x.id)===regionFor(e.ex)))
 .map(x=>({x,same:family.includes(x.id),ref:reference4(x.id)}))
 .sort((a,b)=>(+b.same-+a.same)||Number(!!b.ref)-Number(!!a.ref)).slice(0,3);
}
function candidates4(){
 const e=S.active?.exercises[ui.swap];if(!e)return '';
 const n=workSets(e).filter(s=>!s.done).length;
 const pain=todayCheck()?.[4]>0;
 const list=pain?[]:options4(e);
 return `<div class="card" style="margin:12px 0;padding:14px"><div class="kick">${esc(exInfo(e.ex).name)} · 남은 ${n}세트</div>
 <p class="small mute">${pain?'통증을 기록해 추천을 숨겼어요.':list.length?'완료한 세트는 그대로 남아요. 최근 첫 본 세트 중량을 불러오며 기록이 없으면 직접 입력해요.':'추천 후보가 없어요. 전체 목록에서 선택하세요.'}</p>
 ${list.map(({x,same,ref})=>`<button class="goalRow3" data-a="pick" data-id="${esc(x.id)}"><span><b style="color:var(--ink)">${esc(x.name)}</b><br><small>${same?'비슷한 동작':'같은 부위'}${ref?' · '+ref.date:''}</small></span><b style="color:var(--acc)">${ref?`${fmtW(ref.weight)}${unit(x.id)} × ${ref.n}회`:'직접 입력'} ›</b></button>`).join('')}</div><div class="grp">전체 운동</div>`;
}
function preview4(id){
 const i=ui.swap,e=S.active?.exercises[i];
 if(!e||id===e.ex){toast('다른 운동을 선택하세요');return}
 const ref=reference4(id),count=workSets(e).filter(s=>!s.done).length;
 if(!count){toast('남은 본 세트가 없어요');return}
 sheet(`<div class="phead"><h2>대체 운동 확인</h2><button data-a="close">닫기</button></div>
 <p class="small mute">${esc(exInfo(e.ex).name)} →</p><h2>${esc(exInfo(id).name)}</h2>
 <p>${ref?`${ref.date} 첫 본 세트 · ${fmtW(ref.weight)}${unit(id)} × ${ref.n}회`:'이 종목은 기록이 없어요. 맨몸은 0을 입력하세요.'}</p>
 <label class="field">남은 ${count}세트에 적용할 중량 (${unit(id)})<input id="replaceWeight" type="number" inputmode="decimal" min="0" step="any" value="${ref&&!todayCheck()?.[4]?ref.weight:''}"></label>
 <p class="small mute">이번 운동만 변경해요. 완료한 세트는 유지하고 남은 본 세트의 반복 수를 가져와요. 새 종목에 맞게 횟수를 확인하세요.</p>
 <button class="btn pri" data-a="apply4" data-id="${esc(id)}" data-source="${esc(e.id)}">남은 세트 변경</button>
 <button class="btn ghost" data-a="swapEx" data-e="${i}">다시 선택</button>`);
}
  function swapExercise(i,id,chosen){
    const e=S.active?.exercises[i];
    if(!e||id===e.ex)return;
    const done=e.sets.filter(s=>s.done);
    const remaining=e.sets.filter(s=>!s.done&&!s.warm);
    if(!remaining.length){toast('남은 본 세트가 없어요. 운동 추가를 이용하세요');return}
    const weight=chosen??reference4(id)?.weight??0;
    const next={id:rid(),from4:e.from4||e.ex,ex:id,key:null,inc:0,pct:false,sets:remaining.map(s=>({...s,id:rid(),w:weight,amrap:false,prog:false}))};
    if(done.length){
      e.sets=done;
      e.key=null;e.pct=false;e.inc=0;
      S.active.exercises.splice(i+1,0,next);
    }else S.active.exercises[i]=next;
    saveState();renderWk();
  }
  // 진행 중인 운동의 사레레를 머신 숄더프레스로 (한 번만)
  const clone = o => JSON.parse(JSON.stringify(o));
  // fresh(계획) 위에 src의 세트 값을 순서대로 덮어씀
  function mergeInto(fresh, src, onlyDone) {
    const used = new Set();
    for (const de of src) {
      let fe = fresh.find(f => f.ex === de.ex && !used.has(f.id));
      if (!fe) {
        if (de.sets.some(x => !onlyDone || x.done)) {
          fe = clone(de);
          fe.sets = fe.sets.filter(x => !onlyDone || x.done);
          fresh.push(fe);
        }
        continue;
      }
      used.add(fe.id);
      de.sets
        .filter(x => !x.warm)
        .forEach((ds, k) => {
          if (onlyDone && !ds.done) return;
          const fs = fe.sets.filter(x => !x.warm)[k];
          if (fs) {
            fs.w = ds.w;
            fs.r = ds.r;
            fs.done = !!ds.done;
          } else fe.sets.push({ ...clone(ds), id: rid() });
        });
    }
    return fresh;
  }
  function dayIndexOf(w) {
    const p = curProg();
    if (!p) return -1;
    if (w.pid === p.id && w.day != null) return w.day;
    return p.days.findIndex(d => w.title === `${p.name} · ${d.name}`);
  }
  // 이어 하기는 원본을 보존하고 완료 시 같은 기록만 교체한다.
  // 끝낸 운동을 다시 열어 남은 세트까지 이어서 하기
  function continueWorkout(id) {
    const w = S.workouts.find(x => x.id === id);
    if (!w) return;
    if (S.active) {
      toast('진행 중인 운동을 먼저 끝내거나 취소해 주세요');
      return;
    }
    const di = dayIndexOf(w);
    let ex;
    if (w.plan) ex = mergeInto(clone(w.plan), [], false);
    else if (di >= 0)
      ex = mergeInto(
        buildWorkout(di).exercises,
        w.exercises.map(e => ({
          ...e,
          sets: e.sets.map(x => ({ ...x, done: true })),
        })),
        false
      );
    else ex = clone(w.exercises);
    const a={...clone(w),exercises:ex,end:null,revising:true,segmentStart:Date.now(),carried:elapsed(w)};
    delete a.plan;delete a.durationMs;delete a.progBefore;
    S.active = a;
    saveState(true);
    closeSheet();
    openWk();
    render();
    toast('남은 세트까지 다시 불러왔어요');
  }
  function setMinPlate(v) {
    S.minPlate = v;
    const a = S.active;
    if (a)
      for (const e of a.exercises)
        if (exInfo(e.ex).barbell)
          for (const x of e.sets)
            if (!x.done)
              x.w = Math.max(S.barWeight, roundPlate(x.w, plateStep()));
    saveState(true);
    render();
    renderWk();
    toast(`바벨 무게를 ${fmtW(plateStep())}kg 단위로 맞출게요`);
  }
  let askedPlate = false;
  function askPlate() {
    if (S.minPlate || askedPlate) return;
    askedPlate = true;
    ask(
      '헬스장에서 가장 작은 원판은?',
      '바벨 무게를 그 원판으로 만들 수 있는 단위로 맞춰 드려요. 설정에서 언제든 바꿀 수 있어요.',
      [
        ['1.25kg 원판 있음 → 2.5kg 단위', () => setMinPlate(1.25)],
        ['2.5kg가 가장 작음 → 5kg 단위', () => setMinPlate(2.5)],
        ['5kg가 가장 작음 → 10kg 단위', () => setMinPlate(5)],
      ]
    );
  }
  let migrated = false;
  function migrate() {
    if (migrated) return;
    migrated = true;
    const a = S.active;
    if (!a) return;
    let ch=false;
    if(a.revising||!a.pid){
      if (ch) saveState(true);
      return;
    }
    for (const e of a.exercises)
      if (!e.from4 && e.ex === 'lateralRaise' && !e.sets.some(s => s.done)) {
        e.ex = 'machineShoulderPress';
        e.key = 'machineShoulderPress';
        const w = lastWeight('machineShoulderPress');
        e.sets = e.sets.map(s => ({ ...s, w, r: 12, t: 12 }));
        ch = true;
      }
    if (ch) saveState(true);
  }
  function addExercise(id) {
    const prev = lastSets(id),
      w =
        S.nextByEx && S.nextByEx[id] != null
          ? S.nextByEx[id]
          : prev.length
            ? Math.max(...prev.map(s => s.w))
            : exInfo(id).start,
      r = prev[0] ? prev[0].r : 10;
    S.active.exercises.push({
      id: rid(),
      ex: id,
      key: null,
      inc: 0,
      pct: false,
      sets: [0, 1, 2].map(() => ({
        id: rid(),
        w,
        r,
        t: r,
        amrap: false,
        warm: false,
        done: false,
      })),
    });
    saveState();
    renderWk();
  }

  // ---------- 휴식 타이머 ----------
  let actx = null;
  function unlockAudio() {
    try {
      if (!actx) {
        const A = window.AudioContext || window.webkitAudioContext;
        if (A) actx = new A();
      }
      if (actx && actx.state === 'suspended') actx.resume();
    } catch (e) {}
  }
  function beep() {
    try {
      if (actx) {
        const n = actx.currentTime;
        [0, 0.28, 0.56].forEach(d => {
          const o = actx.createOscillator(),
            g = actx.createGain();
          o.frequency.value = d === 0.56 ? 1175 : 880;
          g.gain.setValueAtTime(0.0001, n + d);
          g.gain.exponentialRampToValueAtTime(0.35, n + d + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0001, n + d + 0.22);
          o.connect(g);
          g.connect(actx.destination);
          o.start(n + d);
          o.stop(n + d + 0.24);
        });
      }
    } catch (e) {}
    try {
      navigator.vibrate && navigator.vibrate([200, 100, 200]);
    } catch (e) {}
  }
  function restFor(ex) {
    const v = S.restByEx && S.restByEx[ex];
    const seconds=v||S.restSeconds;
    return Number.isFinite(seconds)&&seconds>=5?seconds:120;
  }
  function startRest(ex) {
    const sec = restFor(ex);
    rest = { end: Date.now() + sec * 1000, total: sec * 1000, ex };
    updateRest();
  }
  function stopRest() {
    rest = null;
    updateRest();
  }
  function updateRest() {
    const on = !!rest && ui.wkOpen;
    $('#rest').classList.toggle('on', on);
    if (!rest) return;
    const left = rest.end - Date.now();
    if (left <= 0) {
      rest = null;
      beep();
      toast('휴식 끝! 다음 세트');
      updateRest();
      return;
    }
    $('#restclock').textContent = dur(Math.ceil(left / 1000));
    $('#restlab').textContent = rest.ex
      ? `${exInfo(rest.ex).name} · ${dur(rest.total / 1000)}`
      : '';
    $('#restfill').style.width = 100 - (left / rest.total) * 100 + '%';
  }
  setInterval(() => {
    if (rest) updateRest();
    document.querySelectorAll('[data-clock]').forEach(n => {
      if (S.active) n.textContent = clockText(S.active);
    });
    const td = $('[data-today]');
    if (td) {
      td.textContent = hm(timeSum(dayStart()));
      $('[data-weektime]').textContent = hm(timeSum(weekStart()));
    }
  }, 250);

  // ---------- 시트 ----------
  function sheet(html) {
    $('#panel').innerHTML = html;
    $('#sheet').classList.add('open');
    $('#panel').scrollTop = 0;
  }
  function closeSheet() {
    $('#sheet').classList.remove('open');
    $('#panel').innerHTML = '';
  }
  let askActs = [];
  function ask(title, msg, acts) {
    askActs = acts;
    sheet(
      `<div class="phead"><span style="min-width:56px"></span><h2>${esc(title)}</h2><button data-a="close">닫기</button></div><p class="mute" style="text-align:center;margin:0 0 16px">${esc(msg)}</p>` +
        acts
          .map(
            ([n, , c], i) =>
              `<button class="btn ${c ? '' : 'pri'}" style="margin-bottom:10px;${c === 'bad' ? 'color:var(--bad)' : ''}" data-a="askDo" data-i="${i}">${esc(n)}</button>`
          )
          .join('')
    );
  }

  function progSheet(id) {
    const p = findProg(id),
      active = S.program && S.program.pid === id;
    sheet(
      `<div class="phead"><button data-a="close">${I.back}</button><h2>${esc(p.name)}</h2><span style="min-width:56px"></span></div>
 <span class="pill">${p.level}</span><span class="pill">${p.goal}</span><span class="pill">주 ${p.dpw}회</span>
 <p class="big" style="margin:12px 0 6px">${esc(p.tagline)}</p><p class="mute">${esc(p.about)}</p>
 <button class="btn pri" data-a="setup" data-id="${id}" style="margin:6px 0 18px">${active ? '무게 다시 설정' : '이 프로그램 시작'}</button>
 <p class="h" style="margin-bottom:10px">구성 · ${p.days.length}일 사이클</p>` +
        p.days
          .map(
            (d, i) =>
              `<div class="card"><div class="dayhd">Day ${i + 1} · ${esc(d.name)}</div>${dayEx(
                p,
                i
              )
                .map(
                  te =>
                    `<div class="list-line"><span>${esc(exInfo(te.ex).name)}</span><span class="num">${scheme(te.sets)}</span></div>`
                )
                .join('')}</div>`
          )
          .join('')
    );
  }

  function setupSheet(id) {
    const p = findProg(id),
      same = S.program && S.program.pid === id;
    const val = inp => {
      if (same && S.program.weights[inp.key] != null)
        return S.program.weights[inp.key];
      const ex = inp.key.split('.')[0];
      if (p.tm) {
        const b = bestE1(ex);
        if (b) return roundPlate(b * 0.9, plateStep());
      } else {
        const l = lastSets(ex);
        if (l.length) return Math.max(...l.map(s => s.w));
      }
      return inp.value;
    };
    sheet(`<div class="phead"><button data-a="prog" data-id="${id}">${I.back}</button><h2>${p.tm ? '트레이닝 맥스' : '시작 무게'}</h2><button data-a="startProg" data-id="${id}">시작</button></div>
 ${p.inputs.map(inp => `<div class="field"><label for="in-${inp.key}">${esc(inp.label)}</label><input id="in-${inp.key}" inputmode="decimal" data-k="${inp.key}" value="${fmtW(val(inp))}"><span class="mute">kg</span></div>`).join('')}
 <p class="mute small" style="margin-top:12px">${p.tm ? 'TM은 1RM의 약 90%로 넣으세요. 기록이 있으면 추정치로 미리 채워 둡니다.' : '목표 횟수를 여유 있게 채울 수 있는 무게로 시작하세요. 여기 없는 보조 운동은 지난 기록의 무게를 이어서 써요.'}</p>
 ${S.program && !same ? '<p class="small" style="color:var(--warn)">지금 진행 중인 프로그램은 종료되고 이 프로그램으로 바뀝니다. 운동 기록은 그대로 남아요.</p>' : ''}
 <button class="btn pri" data-a="startProg" data-id="${id}" style="margin-top:14px">시작하기</button>`);
  }

  function histSheet(id) {
    const w = S.workouts.find(x => x.id === id);
    if (!w) return;
    sheet(`<div class="phead"><button data-a="close">${I.back}</button><h2>${esc(w.title)}</h2><span style="min-width:56px"></span></div>
 ${Array.isArray(w.check4)?`<p class="small mute">운동 당시 · ${summary4(w.check4)}</p>`:""}
 <div class="tiles"><div class="tile"><span class="mute small">${dayStr(w.start)}</span><b>${dur(elapsed(w) / 1000)}</b></div><div class="tile"><span class="mute small">볼륨</span><b>${vol(wVol(w))}</b></div><div class="tile"><span class="mute small">세트</span><b>${wSets(w)}</b></div></div>
 ${w.exercises
   .map(e => {
     let wi = 0;
     return `<div class="card"><p class="h" style="margin-bottom:6px">${esc(exInfo(e.ex).name)}${e.from4?" · "+esc(exInfo(e.from4).name)+" 대체":""}</p>${e.sets.map(s => `<div class="list-line"><span class="num"><b style="display:inline-block;width:24px;color:${s.warm ? 'var(--warn)' : 'var(--mute)'}">${s.warm ? 'W' : ++wi}</b>${fmtW(s.w)}${unit(e.ex)} × ${s.r}</span><span class="num">${!s.warm && s.w > 0 ? '1RM ' + fmtW(Math.round(e1(s.w, s.r))) : ''}</span></div>`).join('')}</div>`;
   })
   .join('')}
 <button class="btn" data-a="report2" data-id="${esc(id)}" style="margin-bottom:10px">운동 리포트</button>
 <button class="btn" data-a="editHistory" data-id="${esc(id)}" style="margin-bottom:10px">기록 수정</button>
 <button class="btn pri" data-a="cont" data-id="${id}" style="margin-bottom:10px">이어서 하기 (남은 세트 불러오기)</button>
 <button class="btn" data-a="repeat" data-id="${id}" style="margin-bottom:10px">처음부터 다시 하기</button>
 <button class="btn ghost" data-a="delHist" data-id="${id}">기록 삭제</button>`);
  }

  const SYN = [
    ['둔근', '엉덩이', '힙', '볼기'],
    ['햄스트링', '뒤허벅지', '뒷벅지'],
    ['대퇴사두', '앞허벅지', '앞벅지'],
    ['내전근', '안쪽허벅지'],
    ['이두', '알통', '이두근'],
    ['삼두', '삼두근'],
    ['전완', '팔뚝', '손목'],
    ['종아리', '카프'],
    ['코어', '복근', '배', '복부'],
    ['등', '광배', '날개'],
    ['어깨', '삼각근', '숄더'],
    ['가슴', '흉근', '체스트'],
    ['하체', '다리'],
  ];
  function hay(e) {
    const raw = [e.name, extraMoves[e.id]?.alias || '', e.muscle, TARGET[e.id] || '', ARM[e.id] || ''].join(
      ' '
    );
    const toks = raw.split(/[\s·()\/,~]+/).filter(Boolean);
    let h = raw;
    for (const g of SYN)
      if (toks.some(t => g.includes(t))) h += ' ' + g.join(' ');
    return h.replace(/\s/g, '').toLowerCase();
  }
  function pickerSheet(q = '') {
    const qq = q.replace(/\s/g, '').toLowerCase();
    const list = allEx().filter(e => !qq || hay(e).includes(qq));
    const groups = [];
    for (const m of MUSCLES) {
      if (m === '팔') {
        for (const sub of ['이두', '삼두', '전완'])
          groups.push([
            `팔 · ${sub}`,
            e => e.muscle === '팔' && (ARM[e.id] || '이두') === sub,
          ]);
      } else groups.push([m, e => e.muscle === m]);
    }
    const body = groups
      .map(([m, f]) => {
        const it = list.filter(f);
        return it.length
          ? `<div class="grp">${m}</div>` +
              it
                .map(
                  e =>
                    `<button class="pick" data-a="pick" data-id="${e.id}"><span>${esc(e.name)}</span><span class="mute small">${TARGET[e.id] || (e.barbell ? '바벨' : '')}</span></button>`
                )
                .join('')
          : '';
      })
      .join('');
    if (!$('#pickq')) {
      sheet(
        `<div class="phead"><button data-a="close">닫기</button><h2>${ui.swap != null ? '대체 운동' : '운동 추가'}</h2><button data-a="newEx">+ 새 운동</button></div><input class="search" id="pickq" placeholder="운동 검색" value="${esc(q)}"><div id="picklist">${ui.swap!=null&&!q?candidates4():""}${body}</div>`
      );
    } else
      $('#picklist').innerHTML =
        (ui.swap!=null&&!q?candidates4():"")+body ||
        '<p class="mute" style="text-align:center;padding:20px">찾는 운동이 없으면 “+ 새 운동”으로 추가하세요.</p>';
  }

  function newExSheet() {
    sheet(`<div class="phead"><button data-a="addEx">${I.back}</button><h2>새 운동</h2><button data-a="saveEx">추가</button></div>
 <div class="field"><input id="nxName" placeholder="운동 이름" style="width:100%;text-align:left"></div>
 <div class="field"><label for="nxM">부위</label><select id="nxM">${MUSCLES.map(m => `<option>${m}</option>`).join('')}</select></div>
 <div class="field"><label for="nxB">바벨 운동</label><input type="checkbox" id="nxB" style="width:24px;height:24px"></div>`);
  }

  function plateSheet(target) {
    if(!Number.isFinite(target)||target<0||target>10000){toast('목표 중량을 확인하세요');return}
    const bar = S.barWeight;
    let side = Math.max(0, (target - bar) / 2);
    const out = [];
    for (const p of [25, 20, 15, 10, 5, 2.5, 1.25].filter(
      x => x >= (S.minPlate || 1.25)
    )) {
      const n = Math.floor((side + 1e-4) / p);
      if (n) {
        out.push([p, n]);
        side -= n * p;
      }
    }
    const col = {
      25: '#ff5d6c',
      20: '#3d7bff',
      15: '#ffd23f',
      10: '#2fbf71',
      5: '#eef1f8',
    };
    const loaded = bar + 2 * out.reduce((a, [p, n]) => a + p * n, 0);
    sheet(`<div class="phead"><span style="min-width:56px"></span><h2>원판 계산기</h2><button data-a="close">닫기</button></div>
 <div class="field"><label for="plW">목표 무게</label><input id="plW" inputmode="decimal" value="${fmtW(target)}"><span class="mute">kg</span></div>
 <div class="plates"><span class="barx"></span>${out.map(([p, n]) => Array.from({ length: n }, () => `<i style="height:${30 + p * 3.6}px;background:${col[p] || '#8d96b3'}"></i>`).join('')).join('')}</div>
 <p class="mute small">한쪽에 끼울 원판 · 바 ${fmtW(bar)}kg</p>
 ${out.length ? out.map(([p, n]) => `<div class="list-line"><span>${fmtW(p)}kg</span><span class="num">× ${n}</span></div>`).join('') : '<p>빈 바만 들면 돼요.</p>'}
 ${Math.abs(loaded - target) > 0.01 ? `<p class="small" style="color:var(--warn)">정확히 맞출 수 없어 ${fmtW(loaded)}kg로 계산했어요.</p>` : ''}`);
  }

  function settingsSheet() {
    const p = curProg();
    sheet(`<div class="phead"><span style="min-width:56px"></span><h2>설정</h2><button data-a="close">완료</button></div>
 <div class="field"><label for="sRest">기본 휴식 시간</label><select id="sRest">${[60, 90, 120, 150, 180, 240, 300].map(s => `<option value="${s}" ${s === S.restSeconds ? 'selected' : ''}>${dur(s)}</option>`).join('')}</select></div>
 <div class="field"><label for="sPlate">가장 작은 원판</label><select id="sPlate">${[1.25, 2.5, 5].map(v => `<option value="${v}" ${v === (S.minPlate || 1.25) ? 'selected' : ''}>${v}kg (${v * 2}kg 단위)</option>`).join('')}</select></div>
 <div class="field"><label for="sBar">빈 바 무게</label><select id="sBar">${[20, 15, 10].map(b => `<option value="${b}" ${b === S.barWeight ? 'selected' : ''}>${b}kg</option>`).join('')}</select></div>
 <div class="field"><label for="sGuide">운동 자세 그림·주의점 보기</label><input type="checkbox" id="sGuide" ${S.guide === false ? '' : 'checked'} style="width:24px;height:24px"></div>
 <p class="mute small">휴식 중에 ±5초로 바꾸면 그 운동은 다음부터 바꾼 시간으로 시작해요. ${S.restByEx && Object.keys(S.restByEx).length ? '<button data-a="resetRest" style="color:var(--acc);font-weight:600;min-height:0;padding:0">운동별 휴식 시간 초기화</button>' : ''}</p>
 <p class="mute small">세트를 체크하면 휴식 타이머가 자동으로 시작돼요. 끝나면 소리가 나요(무음 모드에선 소리가 안 나요).</p>
 ${p ? `<p class="grp">진행 중인 프로그램</p><div class="list-line"><span>${esc(p.name)}</span><span>완료 ${S.program.done || 0}회</span></div><button class="btn ghost" data-a="endProg">프로그램 종료</button>` : ''}
 <p class="grp">데이터</p><p class="mute small syncState">${status}</p>
 ${user?.email ? `<p class="mute small">로그인 이메일: ${esc(user.email)}</p>` : ''}
 <div class="tools">${user ? '<button class="btn" data-a="logout">로그아웃</button>' : '<details style="grid-column:1/-1"><summary>개인 동기화 연결</summary><p class="small mute">서버에 동기화 키를 설정한 경우만 연결할 수 있어요. 연결은 이 탭에서 유지됩니다. 기기 기록을 먼저 백업하세요.</p><input type="password" autocomplete="off" id="accessKey" placeholder="개인 동기화 키" style="width:100%;font-size:16px;padding:12px;background:var(--card2);color:white"><button class="btn pri" data-a="login">연결</button></details>'}
 <button class="btn" data-a="restore">기록 가져오기</button>
 <button class="btn" data-a="disk">백업 파일 저장</button>
 <button class="btn" data-a="backups">기기 자동 백업</button>
 ${user?'<button class="btn" data-a="syncNow">'+(conflict?'동기화 충돌 해결':'지금 동기화')+'</button>':''}</div>
 ${user ? `<div class="card"><b>GitHub 운동 기록 백업</b><p class="small mute githubState">${esc(githubStatus)}</p><button class="btn" data-a="githubBackupNow">지금 백업 확인</button></div>` : ''}
 <button class="btn" data-a="copyBackup" style="margin-bottom:10px">백업 복사 (JSON)</button>
 <button class="btn ghost" data-a="reset">모든 기록 삭제</button>`);
  }

  // ---------- 이벤트 ----------
  document.addEventListener('click', ev => {
    const b = ev.target.closest('[data-a]');
    if (!b) return;
    const a = b.dataset.a,
      d = b.dataset;
    if(!ready)return;
    if(stale && !['disk','copyBackup','settings','wkMin','close','backups','getSnapshot','tab'].includes(a)){
      toast('설정에서 파일 백업 후 새로고침하세요');return;
    }
    const w = S.active,
      e = d.e != null && w ? w.exercises[+d.e] : null;
    if(w?.pausedAt && ['toggle','addSet','delSet','addEx','delEx','swapEx','warm'].includes(a)){toast('운동을 먼저 재개해 주세요');return}
    switch (a) {
      case 'pauseSession': pauseSession(w); break;
      case 'condition':conditionSheet();break;
      case 'check4':{
        document.querySelectorAll('[data-a="check4"][data-field="'+d.field+'"]').forEach(el=>el.setAttribute('aria-pressed',String(el===b)));
        const v=read4();
        $('#feedback4').textContent=v[4]>0?'통증이 있는 날은 증량과 대체 운동 추천을 숨겨요.':v.includes(-1)?v.filter(x=>x>=0).length+' / 5 선택':status4(v);
        break;
      }
      case 'saveCondition':save4();break;
      case 'apply4':{
        const input=$('#replaceWeight'),n=Number(input.value),i=ui.swap;
        if(!input.value.trim()||!Number.isFinite(n)||n<0||n>9999){toast('0~9999 사이의 중량을 입력하세요');break}
        if(!S.active||S.active.pausedAt||S.active.exercises[i]?.id!==d.source){closeSheet();ui.swap=null;break}
        closeSheet();swapExercise(i,d.id,n);ui.swap=null;break;
      }
      case 'tab':
        ui.tab = +d.i;
        render();
        window.scrollTo(0, 0);
        break;
      case 'settings':
        settingsSheet();
        break;
      case 'resume':
        openWk();
        break;
      case 'startDay': {
        const x = buildWorkout(+d.i);
        if (x) startWorkout(x);
        break;
      }
      case 'startEmpty':
        startWorkout({
          id: rid(),
          title: '자유 운동',
          pid: null,
          day: null,
          start: Date.now(),
          end: null,
          exercises: [],
        });
        if (!w) setTimeout(() => pickerSheet(), 50);
        break;
      case 'prog':
        progSheet(d.id);
        break;
      case 'setup':
        setupSheet(d.id);
        break;
      case 'startProg': {
        const p = findProg(d.id),
          wts = {};
        document.querySelectorAll('#panel [data-k]').forEach(i => {
          const raw=i.value.trim().replace(',', '.');
          wts[i.dataset.k] = /^(?:\d+\.?\d*|\.\d+)$/.test(raw)?Number(raw):NaN;
        });
        if(!Object.values(wts).every(n=>Number.isFinite(n)&&n>=0&&n<=9999)){
          toast('시작 중량을 0~9999 사이로 입력하세요');break;
        }
        if (S.program && S.program.pid === p.id)
          Object.assign(S.program.weights, wts);
        else
          S.program = {
            pid: p.id,
            pos: 0,
            weights: wts,
            fails: {},
            done: 0,
            started: Date.now(),
          };
        saveState(true);
        closeSheet();
        ui.tab = 0;
        render();
        window.scrollTo(0, 0);
        toast(`${p.name} 시작!`);
        break;
      }
      case 'hist':
        histSheet(d.id);
        break;
      case 'editHistory':editHistory(d.id);break;
      case 'saveEdit':saveEdit(d.id);break;
      case 'trash':trashSheet();break;
      case 'recoverOne':recoverOne(d.id);break;
      case 'backups':backupSheet();break;
      case 'getSnapshot':download(snapshots()[+d.i].data);break;
      case 'recoverSnapshot':recoverSnapshot(+d.i);break;
      case 'syncNow':resolveSync();break;
      case 'githubBackupNow':
        if (pending || blocked) { toast('계정 동기화를 먼저 완료해 주세요'); break; }
        void githubBackup(true); break;
      case 'cont':
        continueWorkout(d.id);
        break;
      case 'repeat': {
        const o = S.workouts.find(x => x.id === d.id);
        closeSheet();
        const di = dayIndexOf(o);
        if (di >= 0) {
          const x = buildWorkout(di);
          if (x) {
            startWorkout(x);
            break;
          }
        }
        startWorkout({
          id: rid(),
          title: o.title,
          pid: null,
          day: null,
          start: Date.now(),
          end: null,
          exercises: o.exercises.map(x => ({
            id: rid(),
            ex: x.ex,
            key: null,
            inc: 0,
            pct: false,
            sets: x.sets.map(s => ({
              id: rid(),
              w: s.w,
              r: s.r,
              t: s.r,
              amrap: false,
              warm: s.warm,
              done: false,
            })),
          })),
        });
        break;
      }
      case 'delHist':
        if(S.active?.id===d.id){toast('진행 중인 기록은 삭제할 수 없어요');break}
        ask('휴지통으로 옮길까요?','30일 동안 기록 탭에서 복구할 수 있어요.',[
          ['휴지통으로 이동',()=>moveToTrash(S.workouts.filter(x=>x.id===d.id)),'bad']
        ]);
        break;
      case 'askDo': {
        const f = askActs[+d.i];
        closeSheet();
        f && f[1]();
        break;
      }
      case 'close':
        ui.swap = null;
        closeSheet();
        break;
      case 'wkMin':
        closeWk();
        break;
      case 'wkFinish':
        document.activeElement && document.activeElement.blur();
        confirmFinish(w);break;
      case 'wkCancel':
        if (!started(w)) {
          stopRest();
          S.active = null;
          saveState(true);
          closeWk();
          toast('운동을 취소했어요');
          break;
        }
        ask('운동을 취소할까요?', '이번 운동 기록이 사라져요.', [
          [
            '기록 버리기',
            () => {
              stopRest();
              S.active = null;
              saveState(true);
              closeWk();
            },
            'bad',
          ],
        ]);
        break;
      case 'toggle': {
        unlockAudio();
        const s = e.sets[+d.s];
        if(!s.done&&!started(w)&&!w.revising){w.start=Date.now();w.pausedMs=0}
        s.done = !s.done;
        if (s.done) {
          try {
            navigator.vibrate && navigator.vibrate(30);
          } catch (x) {}
          if(!s.warm){startRest(e.ex);rest.source=s.id}
        }else if(s.id&&rest?.source===s.id)stopRest();
        saveState();
        renderWk();
        break;
      }
      case 'addSet': {
        const ws = workSets(e),
          l = ws[ws.length - 1] ||
            e.sets[e.sets.length - 1] || {
              w: exInfo(e.ex).start,
              r: 10,
              t: 10,
            };
        e.sets.push({
          id: rid(),
          w: l.w,
          r: l.r,
          t: l.t,
          amrap: false,
          warm: false,
          done: false,
        });
        saveState();
        renderWk();
        break;
      }
      case 'delSet':
        if(rest?.source && e.sets.at(-1)?.id===rest.source)stopRest();
        e.sets.pop();
        saveState();
        renderWk();
        break;
      case 'menu':
        ui.menu = ui.menu === e.id ? null : e.id;
        renderWk();
        break;
      case 'warm': {
        ui.menu = null;
        if (!e.sets.some(s => s.warm)) {
          const top = Math.max(S.barWeight, ...workSets(e).map(s => s.w)),
            ws = [];
          for (const [p, r] of [
            [0, 10],
            [0.4, 5],
            [0.6, 3],
            [0.8, 2],
          ]) {
            const x = p
              ? Math.max(S.barWeight, roundPlate(top * p, plateStep()))
              : S.barWeight;
            if (x >= top || (ws.length && ws[ws.length - 1].w === x)) continue;
            ws.push({
              id: rid(),
              w: x,
              r,
              t: r,
              amrap: false,
              warm: true,
              done: false,
            });
          }
          e.sets.unshift(...ws);
          saveState();
        }
        renderWk();
        break;
      }
      case 'plates':
        ui.menu = null;
        renderWk();
        plateSheet(Math.max(S.barWeight, ...workSets(e).map(s => s.w)));
        break;
      case 'delEx':
        ui.menu = null;
        if(rest?.source && e.sets.some(set=>set.id===rest.source))stopRest();
        w.exercises.splice(+d.e, 1);
        saveState();
        renderWk();
        break;
      case 'addEx':
        ui.swap = null;
        $('#panel').innerHTML = '';
        pickerSheet();
        break;
      case 'swapEx':
        ui.menu = null;
        ui.swap = +d.e;
        renderWk();
        $('#panel').innerHTML = '';
        pickerSheet();
        break;
      case 'pick':
        if(ui.swap!=null)preview4(d.id);
        else {closeSheet();addExercise(d.id)}
        break;
      case 'newEx':
        newExSheet();
        setTimeout(() => {
          const n = $('#nxName');
          n && n.focus();
        }, 60);
        break;
      case 'saveEx': {
        const name = ($('#nxName').value || '').trim();
        if(/[<>]/.test(name)||name.length>100){toast('꺾쇠 없이 100자 이내로 입력하세요');break}
        if (!name) {
          toast('운동 이름을 적어 주세요');
          break;
        }
        const id = 'custom.' + rid(),
          bb = $('#nxB').checked;
        S.custom.push({
          id,
          name,
          muscle: $('#nxM').value,
          barbell: bb,
          start: bb ? 20 : 10,
        });
        saveState(true);
        closeSheet();
        if(ui.swap!=null)preview4(id);else if (S.active) addExercise(id);
        break;
      }
      case 'restAdj':
        if (rest) {
          const dd = +d.d * 1000;
          if (rest.total + dd < 5000) break;
          rest.end += dd;
          rest.total += dd;
          if (rest.ex) {
            S.restByEx = S.restByEx || {};
            S.restByEx[rest.ex] = Math.round(rest.total / 1000);
            saveState();
          }
          if (rest.end <= Date.now()) rest = null;
          updateRest();
        }
        break;
      case 'restSkip':
        stopRest();
        break;
      case 'monthToday':
      case 'monthStep':
        ui.monthOffset=a==='monthToday'?0:Math.min(0,(ui.monthOffset||0)+Number(d.dir));
        ui.filterDate=null;ui.allDates=false;render();break;
      case 'dateFilter':
        ui.filterDate=ui.filterDate===d.date?null:d.date;ui.allDates=false;render();break;
      case 'allDates':
        ui.allDates=!ui.filterDate&&!ui.allDates;ui.filterDate=null;render();break;
      case 'weekStep':
      case 'weekHome':
        ui.heatWeek=a==='weekHome'?0:Math.min(0,(ui.heatWeek||0)+Number(d.dir));render();break;
      case 'areaInfo':areaInfo(d.area);break;
      case 'saveGoal':{
        const n=Number($('#weeklyGoal').value);
        if(!Number.isInteger(n)||n<1||n>999){toast('1~999 사이의 정수를 입력하세요');break}
        S.areaGoals={...S.areaGoals,[d.area]:n};saveState();closeSheet();render();break;
      }
      case 'report2':
      case 'rate2':
      case 'share2':
      case 'png2':{
        const w=S.workouts.find(x=>x.id===d.id);
        if(!w)break;
        if(a==='share2'||a==='png2'){exportReport(w,a==='share2');break}
        if(a==='rate2'){w.rpe=Number(d.n);saveWorkout(w);render()}
        showReport(w);break;
      }
      case 'metric3':ui.gmode=d.v;render();break;
      case 'range3':ui.gdays=Number(d.v);render();break;
      case 'jump3':ui.gid=d.id;ui.gmode=d.v;ui.gdays=0;render();window.scrollTo(0,0);break;
      case 'goal3':goal3();break;
      case 'save3':
      case 'clear3':{
        const {key,u}=metric3(ui.gid,ui.gmode);
        const n=Number($('#liftGoal').value);
        if(a==='save3'&&(!Number.isFinite(n)||n<=0||n>99999999||(u==='회'?!Number.isInteger(n):Math.abs(n*100-Math.round(n*100))>0.00001))){
          toast(u==='회'?'1 이상의 정수를 입력하세요':'양수를 소수 둘째 자리까지 입력하세요');break;
        }
        S.liftGoals={...S.liftGoals};
        if(a==='clear3')delete S.liftGoals[key];else S.liftGoals[key]=n;
        saveState();closeSheet();render();toast(a==='clear3'?'목표를 해제했어요':'목표를 저장했어요');break;
      }
      case 'statMode':
        ui.statMode = d.m;
        render();
        break;
      case 'resetRest':
        S.restByEx = {};
        saveState(true);
        settingsSheet();
        toast('운동별 휴식 시간을 기본값으로 돌렸어요');
        break;
      case 'endProg':
        ask(
          '프로그램을 종료할까요?',
          '운동 기록은 남고, 프로그램 진행 상황과 무게 설정만 지워져요.',
          [
            [
              '종료',
              () => {
                S.program = null;
                saveState(true);
                render();
              },
              'bad',
            ],
          ]
        );
        break;
      case 'reset':
        if(S.active){toast('진행 중인 운동을 먼저 마쳐 주세요');break}
        ask('전체 기록을 휴지통으로 옮길까요?','프로그램과 설정은 유지돼요. 기록은 30일 동안 복구할 수 있어요.',[
          ['전체 이동',()=>moveToTrash(S.workouts),'bad']
        ]);
        break;
      case 'restore':
        importSheet();
        break;
      case 'disk':
        download();
        break;
      case 'review':
        preview($('#restoreText').value.trim());
        break;
      case 'login':
        auth
          .signInWithRedirect()
          .catch(() => toast('서버 설정과 동기화 키를 확인하세요'));
        break;
      case 'logout':
        if (working || (pending && !confirm('동기화 전인 기록은 이 기기의 계정 저장소에 남습니다. 연결을 끊을까요?'))) {
          toast('동기화가 끝나면 다시 시도하세요');
          sync();
          break;
        }
        auth
          .signOut()
          .then(() => location.reload())
          .catch(() => toast('로그아웃 실패'));
        break;
      // Conflict resolution is handled by syncNow.
      case 'copyBackup':
        try {
          navigator.clipboard.writeText(JSON.stringify(S)).then(
            () => toast('백업을 복사했어요. 메모 앱에 붙여 두세요.'),
            () => toast('복사하지 못했어요')
          );
        } catch (x) {
          toast('복사하지 못했어요');
        }
        break;
    }
  });
  $('#sheet').addEventListener('click', ev => {
    if (ev.target.id === 'sheet') closeSheet();
  });
  document.addEventListener('input', ev => {
    const t = ev.target;
    if(!ready||stale)return;
    if (t.dataset.f && S.active) {
      const s = S.active.exercises[+t.dataset.e].sets[+t.dataset.s];
      const field=t.dataset.f;
      const raw=t.value.trim().replace(',','.');
      const v=Number(raw);
      const ok=field==='w'?/^(?:\d+\.?\d*|\.\d+)$/.test(raw)&&v<=9999:/^\d+$/.test(raw)&&v<=999;
      t.setAttribute('aria-invalid',String(!ok));
      t.style.outline=ok?'':'2px solid #ff7979';
      if(!ok)return;
      s[field]=v;
      const a = $('#wvol'),
        b = $('#wsets');
      if (a) a.textContent = vol(wVol(S.active));
      if (b) b.textContent = wSets(S.active);
      saveState();
    } else if (t.id === 'pickq') pickerSheet(t.value);
    else if (t.id === 'plW') {
      const v = parseFloat(t.value.replace(',', '.'));
      if (!isNaN(v)) {
        const pos = t.selectionStart;
        plateSheet(v);
        const n = $('#plW');
        n.focus();
        try {
          n.setSelectionRange(pos, pos);
        } catch (x) {}
      }
    }
  });
  document.addEventListener('focusout', ev=>{
    const t=ev.target;
    if(!t.dataset.f||!S.active||t.getAttribute('aria-invalid')!=='true')return;
    const set=S.active.exercises[+t.dataset.e]?.sets[+t.dataset.s];
    if(!set)return;
    t.value=String(set[t.dataset.f]);
    t.removeAttribute('aria-invalid');
    t.style.outline='';
    toast('입력 범위를 벗어나 마지막 유효한 값으로 돌렸어요');
  });
  document.addEventListener('focusin', ev => {
    const t = ev.target;
    if (t.dataset && t.dataset.f) setTimeout(() => t.select(), 0);
  });
  document.addEventListener('change', ev => {
    if(!ready||stale)return;
    const t = ev.target;
    if(t.id==='growthEx'){ui.gid=t.value;ui.gmode=null;render();return}
    if (t.id === 'statEx') {
      ui.statEx = t.value;
      render();
    } else if (t.id === 'anEx') {
      ui.anEx = t.value;
      render();
    } else if (t.id === 'otherDay' && t.value !== '') {
      const x = buildWorkout(+t.value);
      t.value = '';
      if (x) startWorkout(x);
    } else if (t.id === 'sRest') {
      S.restSeconds = +t.value;
      saveState(true);
    } else if (t.id === 'sBar') {
      S.barWeight = +t.value;
      saveState(true);
    } else if (t.id === 'sPlate') {
      setMinPlate(+t.value);
    } else if (t.id === 'sGuide') {
      S.guide = t.checked;
      saveState(true);
      renderWk();
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') saveState(true);
    else if (rest) updateRest();
  });

  // ---------- 시작 ----------
  boot().catch(() => {
    ready=false;
    blocked=true;
    const view=$('#view');
    $('#tabs').innerHTML='';
    $('#gear').hidden=true;
    view.innerHTML='<section class="card"><h2>기록을 열지 못했어요</h2><p>기존 기록을 보호하기 위해 저장을 멈췄어요. 브라우저 저장 권한이나 여유 공간을 확인하고 다시 열어 주세요.</p><button class="btn" id="retryRead">다시 열기</button></section>';
    $('#retryRead').onclick=()=>location.reload();
    if(diskVersion){
      const b=document.createElement('button');
      b.className='btn pri';b.textContent='복구용 원본 보관';
      b.onclick=()=>{
        const link=document.createElement('a');
        link.href=URL.createObjectURL(new Blob([diskVersion],{type:'application/json'}));
        link.download='LiftLog-recovery.json';link.click();
        setTimeout(()=>URL.revokeObjectURL(link.href),5000);
      };
      view.firstChild.append(b);
    }
  });
}
