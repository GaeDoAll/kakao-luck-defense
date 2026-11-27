// ==========================================
// 단톡방 용병단: 5분 운빨 디펜스 - 게임 데이터 & 사운드
// ==========================================

const TIER_ORDER = ['N', 'R', 'SR', 'SSR', 'MYTHIC'];

const TIER_META = {
  N:      { label: '일반', color: '#94a3b8', bg: '#1e293b', glow: 'rgba(148,163,184,0.3)', sellGold: 15,  powerMult: 1 },
  R:      { label: '희귀', color: '#38bdf8', bg: '#0c4a6e', glow: 'rgba(56,189,248,0.45)',  sellGold: 35,  powerMult: 2.4 },
  SR:     { label: '영웅', color: '#c084fc', bg: '#4c1d95', glow: 'rgba(192,132,252,0.55)', sellGold: 80,  powerMult: 5.5 },
  SSR:    { label: '전설', color: '#facc15', bg: '#713f12', glow: 'rgba(250,204,21,0.65)',  sellGold: 180, powerMult: 13 },
  MYTHIC: { label: '신화', color: '#fb7185', bg: '#881337', glow: 'rgba(251,113,133,0.85)', sellGold: 500, powerMult: 32 },
};

const UNITS = {
  // N Tier
  intern: {
    id: 'intern', name: '인턴 최씨', tier: 'N', emoji: '🐣',
    role: '빠른 연사', dmg: 14, atkSpeed: 1.5, range: 145, projColor: '#cbd5e1',
    synergy: '야근족', desc: '열정만 가득한 기본 원거리 딜러'
  },
  alba: {
    id: 'alba', name: '알바생 민지', tier: 'N', emoji: '🧋',
    role: '이속 감소', dmg: 11, atkSpeed: 1.1, range: 155, projColor: '#7dd3fc', slow: 0.25,
    synergy: '카페인이즈', desc: '타격 시 적 이동속도 25% 감소'
  },
  fan: {
    id: 'fan', name: '고장난 선풍기', tier: 'N', emoji: '🌀',
    role: '소범위 스플래시', dmg: 16, atkSpeed: 0.9, range: 125, projColor: '#a5f3fc', splash: 45,
    synergy: '사무기기', desc: '작은 바람으로 주변 적 동시 타격'
  },

  // R Tier
  printer: {
    id: 'printer', name: '고장난 프린터', tier: 'R', emoji: '🖨️',
    role: '잉크 폭발', dmg: 32, atkSpeed: 0.95, range: 150, projColor: '#38bdf8', splash: 65,
    synergy: '사무기기', desc: '종이가 씹히며 주변에 잉크 광역 피해'
  },
  americano: {
    id: 'americano', name: '아이스 아메리카노', tier: 'R', emoji: '☕',
    role: '주변 공속 버프', dmg: 22, atkSpeed: 1.3, range: 140, projColor: '#a16207', auraSpd: 0.22,
    synergy: '카페인이즈', desc: '인접 8칸 아군 공격속도 +22%'
  },
  corpcard: {
    id: 'corpcard', name: '법인카드', tier: 'R', emoji: '💳',
    role: '골드 수급', dmg: 26, atkSpeed: 1.2, range: 150, projColor: '#4ade80', goldOnHit: 2,
    synergy: '자본주의', desc: '공격할 때마다 25% 확률로 +2G 획득'
  },

  // SR Tier
  kim: {
    id: 'kim', name: '카페인 김대리', tier: 'SR', emoji: '⚡',
    role: '치명타 연사', dmg: 64, atkSpeed: 1.85, range: 165, projColor: '#c084fc', crit: 0.3,
    synergy: '야근족', desc: '30% 확률로 2.2배 치명타 폭발'
  },
  park: {
    id: 'park', name: '야근하는 박사원', tier: 'SR', emoji: '💻',
    role: '관통 레이저', dmg: 78, atkSpeed: 1.15, range: 185, projColor: '#a855f7', splash: 55,
    synergy: '야근족', desc: '눈의 핏줄로 강력한 범위 피해'
  },
  bossman: {
    id: 'bossman', name: '화난 팀장님', tier: 'SR', emoji: '🤬',
    role: '기절 강타', dmg: 92, atkSpeed: 0.85, range: 145, projColor: '#f43f5e', stun: 0.65,
    synergy: '야근족', desc: '타격 시 25% 확률로 적 0.65초 기절'
  },

  // SSR Tier
  stock: {
    id: 'stock', name: '주식고수 이과장', tier: 'SSR', emoji: '📈',
    role: '떡상 폭딜', dmg: 195, atkSpeed: 1.3, range: 180, projColor: '#facc15', crit: 0.4, goldOnHit: 5,
    synergy: '자본주의', desc: '막대한 치명타 + 타격 시 골드 수급'
  },
  wfh: {
    id: 'wfh', name: '재택근무 마스터', tier: 'SSR', emoji: '🛌',
    role: '전맵 저격', dmg: 220, atkSpeed: 1.25, range: 450, projColor: '#fde047', splash: 60,
    synergy: '카페인이즈', desc: '이불 속에서 맵 전체를 저격'
  },
  aibot: {
    id: 'aibot', name: '각성 AI 챗봇', tier: 'SSR', emoji: '🤖',
    role: '초고속 연타', dmg: 115, atkSpeed: 2.9, range: 175, projColor: '#22d3ee', chain: 2,
    synergy: '사무기기', desc: '초당 3회 가까운 속도로 번개 연타'
  },

  // MYTHIC Tier
  lupin: {
    id: 'lupin', name: '월급루팡의 신', tier: 'MYTHIC', emoji: '👑',
    role: '광역 레이저+버프', dmg: 480, atkSpeed: 2.4, range: 240, projColor: '#fb7185', splash: 85, auraSpd: 0.45, crit: 0.35,
    synergy: '야근족', desc: '인접 아군 공속 +45% & 광역 폭딜'
  },
  goldcard: {
    id: 'goldcard', name: '전설의 블랙카드', tier: 'MYTHIC', emoji: '💎',
    role: '자본주의 빔', dmg: 520, atkSpeed: 1.9, range: 230, projColor: '#fbbf24', goldOnHit: 12, crit: 0.45,
    synergy: '자본주의', desc: '때릴 때마다 골드 폭발 & 치명타 난사'
  },
  kaltoe: {
    id: 'kaltoe', name: '칼퇴의 화신', tier: 'MYTHIC', emoji: '🚀',
    role: '전맵 스턴 폭격', dmg: 610, atkSpeed: 1.6, range: 480, projColor: '#f472b6', splash: 95, stun: 0.9,
    synergy: '카페인이즈', desc: '맵 전체 광역 폭격 및 0.9초 기절'
  },
  glitchai: {
    id: 'glitchai', name: '시스템 붕괴 AI', tier: 'MYTHIC', emoji: '👾',
    role: '초연사 체인', dmg: 340, atkSpeed: 3.8, range: 240, projColor: '#2dd4bf', chain: 4, slow: 0.4,
    synergy: '사무기기', desc: '4연쇄 번개로 적들을 마비시킴'
  },
  godlife: {
    id: 'godlife', name: '갓생 건물주', tier: 'MYTHIC', emoji: '🏰',
    role: '도박 전용 히든', dmg: 720, atkSpeed: 2.1, range: 280, projColor: '#fef08a', splash: 75, goldOnHit: 15, crit: 0.5,
    synergy: '자본주의', desc: '도박에서만 뜨는 최강 황금 신화'
  }
};

// 신화 조합식 (재료 3개 모이면 즉시 각성 가능)
const MYTHIC_RECIPES = [
  { target: 'lupin',    ingredients: ['kim', 'park', 'americano'], title: '월급루팡의 신' },
  { target: 'goldcard', ingredients: ['stock', 'corpcard', 'intern'], title: '전설의 블랙카드' },
  { target: 'kaltoe',   ingredients: ['bossman', 'wfh', 'alba'], title: '칼퇴의 화신' },
  { target: 'glitchai', ingredients: ['aibot', 'printer', 'fan'], title: '시스템 붕괴 AI' },
];

// 시너지 정의
const SYNERGIES = {
  '야근족':     { need: 3, desc: '야근족 3+: 전체 공격력 +25%', bonusAtk: 0.25 },
  '카페인이즈': { need: 3, desc: '카페인이즈 3+: 전체 공속 +22%', bonusSpd: 0.22 },
  '사무기기':   { need: 3, desc: '사무기기 3+: 적 방어력 무시(피해 +20%)', bonusAtk: 0.20 },
  '자본주의':   { need: 2, desc: '자본주의 2+: 웨이브 보상 골드 +30%', bonusGold: 0.30 },
};

// 데일리 미친 룰 (날짜 시드)
const DAILY_MUTATORS = [
  { id: 'gamble_day', name: '🎰 도박장의 날', desc: '도박 성공률 +8% 증가! 대신 일반 채용 비용 +10G', gambleBonus: 0.08, normalCostDelta: 10 },
  { id: 'speed_day',  name: '⚡ 칼퇴의 날',   desc: '모든 아군 공격속도 +30%! 적 이동속도도 +15%', spdMult: 1.30, enemySpdMult: 1.15 },
  { id: 'rich_day',   name: '💰 성과급 데이', desc: '시작 골드 +120G & 행운석 +2개 지급!', startGold: 120, startLuck: 2 },
  { id: 'crit_day',   name: '💥 억까 방지 데이', desc: '분노 게이지 충전 속도 1.5배!', furyMult: 1.5 },
];

function getDailyMutator() {
  const d = new Date();
  const seed = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  return DAILY_MUTATORS[seed % DAILY_MUTATORS.length];
}

// 메타 유물 (로비 가챠 - 12종, 최대 Lv.10~20 누적 강화, 총 201레벨 = 티켓 약 600~1000장 풀강 설계)
const META_RELICS = [
  { id: 'relic_gold',     name: '황금 사원증',        emoji: '🪪', tier: 'N',      maxLv: 20, weight: 15, desc: '시작 골드 +{v}G',            perLv: 15 },
  { id: 'relic_mobgold',  name: '법인카드 영수증',    emoji: '🧾', tier: 'N',      maxLv: 20, weight: 15, desc: '몹 처치 골드 +{v}%',         perLv: 8 },
  { id: 'relic_hp',       name: '튼튼한 멘탈',        emoji: '🛡️', tier: 'N',      maxLv: 15, weight: 15, desc: '기지 최대 체력 +{v}',        perLv: 1 },
  { id: 'relic_atk',      name: '대리의 분노',        emoji: '🔥', tier: 'R',      maxLv: 20, weight: 10, desc: '모든 유닛 공격력 +{v}%',     perLv: 8 },
  { id: 'relic_spd',      name: '아메리카노 수액',    emoji: '☕', tier: 'R',      maxLv: 20, weight: 10, desc: '모든 유닛 공속 +{v}%',       perLv: 4 },
  { id: 'relic_wavegold', name: '성과급 봉투',        emoji: '✉️', tier: 'R',      maxLv: 20, weight: 10, desc: '웨이브 보상 골드 +{v}%',     perLv: 10 },
  { id: 'relic_luck',     name: '네잎클로버 키링',    emoji: '🍀', tier: 'SR',     maxLv: 16, weight: 6,  desc: '시작 행운석 +{v}개 (2레벨당 +1)', perLv: 0.5 },
  { id: 'relic_crit',     name: '독수리의 눈',        emoji: '🦅', tier: 'SR',     maxLv: 15, weight: 5,  desc: '모든 유닛 치명타 확률 +{v}%', perLv: 2 },
  { id: 'relic_enh',      name: '강화 장인의 망치',   emoji: '🔨', tier: 'SR',     maxLv: 15, weight: 5,  desc: '등급 강화 비용 -{v}%',       perLv: 3 },
  { id: 'relic_gamble',   name: '타짜의 손목',        emoji: '🎲', tier: 'SSR',    maxLv: 15, weight: 3.5, desc: '인생도박 성공률 +{v}%',     perLv: 1.2 },
  { id: 'relic_shiny',    name: '황금 이로치 부적',   emoji: '✨', tier: 'SSR',    maxLv: 15, weight: 3.5, desc: '이로치 등장 확률 +{v}%',     perLv: 1.5 },
  { id: 'relic_crown',    name: '월급루팡의 왕관',    emoji: '👑', tier: 'MYTHIC', maxLv: 10, weight: 2,  desc: '모든 공·속·골드 +{v}%',      perLv: 12 },
];

// ==========================================
// Web Audio API 초경량 신디사이저 효과음
// ==========================================
class SoundFX {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }
  init() {
    if (!this.ctx && (window.AudioContext || window.webkitAudioContext)) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }
  play(type) {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    if (type === 'pop') {
      this._tone(520, 820, 0.08, 'sine', 0.12, now);
    } else if (type === 'coin') {
      this._tone(980, 1320, 0.09, 'triangle', 0.1, now);
    } else if (type === 'merge') {
      this._tone(440, 880, 0.14, 'triangle', 0.16, now);
      this._tone(660, 1100, 0.16, 'sine', 0.14, now + 0.06);
    } else if (type === 'fail') {
      this._tone(240, 120, 0.22, 'sawtooth', 0.12, now);
    } else if (type === 'ssr') {
      [523, 659, 784, 1046].forEach((f, i) => this._tone(f, f * 1.02, 0.14, 'triangle', 0.16, now + i * 0.06));
    } else if (type === 'mythic') {
      [440, 554, 659, 880, 1108, 1318].forEach((f, i) => this._tone(f, f * 1.03, 0.22, 'sawtooth', 0.14, now + i * 0.07));
    } else if (type === 'boss') {
      this._tone(130, 85, 0.45, 'sawtooth', 0.18, now);
    }
  }
  _tone(f1, f2, dur, wave, vol, start) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(f1, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f2), start + dur);
    gain.gain.setValueAtTime(vol, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(start);
    osc.stop(start + dur);
  }
}

const SFX = new SoundFX();
