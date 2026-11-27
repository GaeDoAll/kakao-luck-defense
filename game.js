// ==========================================
// 단톡방 용병단: 5분 운빨 디펜스 - 메인 게임 엔진
// ==========================================

const STORAGE_KEY = 'kakao_luck_defense_save_v1';

const state = {
  // 영구 저장 데이터
  save: {
    nick: '김대리',
    metaTickets: 15, // 첫 방문 보너스 15장
    relics: [],      // 구버전 호환용
    relicLevels: {}, // { relic_id: level }
  },
  // 판별 런 상태
  running: false,
  paused: false,
  speed: 1,
  wave: 1,
  maxWaves: 30,
  waveTimer: 13,
  hp: 12,
  maxHp: 12,
  gold: 95,
  luck: 2,
  fury: 0,
  normalCost: 55,
  tierEnh: { N: 0, R: 0, SR: 0, SSR: 0, MYTHIC: 0 },
  sosUsed: false,
  invincibleTimer: 0,
  shakeTimer: 0,

  // 통계 (영수증용)
  stats: {
    gambleTries: 0,
    gambleSuccess: 0,
    mythicCount: 0,
  },

  // 보드 & 엔티티
  grid: Array(16).fill(null), // 4x4
  enemies: [],
  projectiles: [],
  particles: [],
  shockwaves: [],
  lightnings: [],
  floatTexts: [],
  selectedCell: -1,
  dragInfo: null, // { fromIdx, x, y }
  earlyClearTriggered: false,

  // 도전장 보스
  challenger: null,
  mutator: getDailyMutator(),

  // 캔버스 레이아웃
  layout: { w: 400, h: 400, gridX: 0, gridY: 0, cellSize: 60, trackPts: [] },
  lastTime: 0,
  spawnAccum: 0,
  waveSpawned: 0,
  waveTotalToSpawn: 12,
};

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// ==========================================
// 초기화 & 저장/불러오기
// ==========================================
function loadSave() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      state.save = { ...state.save, ...parsed };
      if (!state.save.relicLevels) state.save.relicLevels = {};
      // 구버전 배열 유물 마이그레이션
      if (Array.isArray(state.save.relics)) {
        state.save.relics.forEach((id) => {
          if (!state.save.relicLevels[id]) state.save.relicLevels[id] = 1;
        });
      }
    }
  } catch (e) {}
  document.getElementById('nickInput').value = state.save.nick || '김대리';
  updateMetaUI();
}

function writeSave() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.save));
  } catch (e) {}
  updateMetaUI();
}

function getRelicLevel(id) {
  return (state.save.relicLevels && state.save.relicLevels[id]) || 0;
}

function getTotalRelicLevel() {
  return META_RELICS.reduce((acc, r) => acc + getRelicLevel(r.id), 0);
}

function getRelicBonus(id) {
  const def = META_RELICS.find((r) => r.id === id);
  if (!def) return 0;
  return getRelicLevel(id) * def.perLv;
}

function updateMetaUI() {
  document.getElementById('metaTicketCount').textContent = state.save.metaTickets;
  document.getElementById('metaTicketsInModal').textContent = state.save.metaTickets;
  const totalLv = getTotalRelicLevel();
  document.getElementById('totalRelicLvText').textContent = totalLv;

  const colAtk = totalLv; // 1레벨당 추가 공격력 +1%
  const colGold = (totalLv * 0.5).toFixed(1); // 1레벨당 추가 골드 +0.5%
  document.getElementById('collectionBonusBanner').textContent =
    `🏆 컬렉션 누적 보너스 (총 Lv.${totalLv}): 추가 공격력 +${colAtk}% · 추가 골드 +${colGold}%`;

  const list = document.getElementById('ownedRelicsList');
  list.innerHTML = '';
  META_RELICS.forEach((r) => {
    const lv = getRelicLevel(r.id);
    const meta = TIER_META[r.tier];
    const isMax = lv >= r.maxLv;
    const val = Math.floor(lv * r.perLv * 10) / 10;
    const nextVal = Math.floor(Math.max(1, lv) * r.perLv * 10) / 10;
    const descStr = r.desc.replace('{v}', lv > 0 ? val : nextVal);

    const div = document.createElement('div');
    div.className = `relic-card ${lv > 0 ? 'owned' : ''} ${isMax ? 'maxed' : ''}`;
    div.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <span>${r.emoji} <strong>${r.name}</strong></span>
        <span class="relic-lvl" style="color:${meta.color}">[${r.tier}] ${isMax ? 'MAX' : `Lv.${lv}/${r.maxLv}`}</span>
      </div>
      <div style="color:#cbd5e1;">${descStr}</div>`;
    list.appendChild(div);
  });
}

function checkChallengeParam() {
  const params = new URLSearchParams(window.location.search);
  const bossParam = params.get('boss');
  if (bossParam) {
    const data = decodeChallengeData(bossParam);
    if (data && data.name) {
      state.challenger = data;
      document.getElementById('challengeBanner').classList.remove('hidden');
      document.getElementById('challengeInfo').textContent =
        `${data.name}님의 덱 (전투력 ${Number(data.power).toLocaleString()})이 Wave 10 보스로 등장합니다!`;
    }
  }
}

// ==========================================
// 캔버스 리사이즈 & 외곽 트랙 계산
// ==========================================
function resizeCanvas() {
  const stage = canvas.parentElement;
  const rect = stage.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const w = rect.width;
  const h = rect.height;
  const minDim = Math.min(w, h);
  const trackPad = 26;
  const cellSize = Math.floor((minDim - trackPad * 2 - 44) / 4);
  const gridW = cellSize * 4;
  const gridX = (w - gridW) / 2;
  const gridY = (h - gridW) / 2;

  const tPad = 22;
  const trackPts = [
    { x: gridX - tPad, y: gridY - tPad },
    { x: gridX + gridW + tPad, y: gridY - tPad },
    { x: gridX + gridW + tPad, y: gridY + gridW + tPad },
    { x: gridX - tPad, y: gridY + gridW + tPad },
  ];

  state.layout = { w, h, gridX, gridY, cellSize, gridW, trackPts };
}

// ==========================================
// 게임 시작 / 웨이브 관리
// ==========================================
function startNewRun() {
  const nick = document.getElementById('nickInput').value.trim() || '무명용병';
  state.save.nick = nick;
  writeSave();

  document.getElementById('lobbyModal').classList.add('hidden');
  document.getElementById('resultModal').classList.add('hidden');

  state.running = true;
  state.paused = false;
  state.wave = 1;
  const bonusHp = Math.floor(getRelicBonus('relic_hp'));
  state.hp = 12 + bonusHp;
  state.maxHp = 12 + bonusHp;
  state.gold = 95 + Math.floor(getRelicBonus('relic_gold')) + (state.mutator.startGold || 0);
  state.luck = 2 + Math.floor(getRelicBonus('relic_luck')) + (state.mutator.startLuck || 0);
  state.fury = 0;
  state.normalCost = 55 + (state.mutator.normalCostDelta || 0);
  state.tierEnh = { N: 0, R: 0, SR: 0, SSR: 0, MYTHIC: 0 };
  state.sosUsed = false;
  state.invincibleTimer = 0;
  state.shakeTimer = 0;

  state.stats = { gambleTries: 0, gambleSuccess: 0, mythicCount: 0 };
  state.grid = Array(16).fill(null);
  state.enemies = [];
  state.projectiles = [];
  state.particles = [];
  state.shockwaves = [];
  state.lightnings = [];
  state.floatTexts = [];
  state.selectedCell = -1;
  state.earlyClearTriggered = false;

  setupWave(1);
  // 시작 시 기본 유닛 1마리 무료 지급
  spawnUnitRandom('N');
  showBanner('🔥 30웨이브 지옥 디펜스 시작! (초고속 1.75x)');
  SFX.play('pop');
  updateHUD();
  if (window.va) window.va('event', { name: 'game_start', data: { mutator: state.mutator.id, has_challenger: !!state.challenger } });
}

function setupWave(w) {
  state.wave = w;
  const isBoss = w % 3 === 0 || w === 30;
  state.waveTimer = w === 30 ? 35 : isBoss ? 22 : 13;
  state.waveSpawned = 0;
  state.waveTotalToSpawn = isBoss ? 10 + Math.floor(w / 2) : 13 + w * 2;
  state.spawnAccum = 0.6;
  state.earlyClearTriggered = false;

  if (isBoss) {
    SFX.play('boss');
    state.shakeTimer = 0.45;
    spawnBoss(w);
  }
}

function spawnEnemy(isBoss = false, customName = null) {
  const pts = state.layout.trackPts;
  const w = state.wave;
  const baseHp = Math.floor(90 * Math.pow(1.34, w - 1));
  const hp = isBoss ? baseHp * (w === 30 ? 18 : 9) : baseHp;
  const baseSpeed = (85 + w * 4) * (state.mutator.enemySpdMult || 1);

  const mobEmojis = ['😪', '📉', '📋', '⏰', '💢', '📑', '🪳', '💣', '👹', '🧟'];
  state.enemies.push({
    x: pts[0].x,
    y: pts[0].y,
    seg: 0,
    hp,
    maxHp: hp,
    speed: isBoss ? baseSpeed * 0.72 : baseSpeed,
    isBoss,
    skillCd: isBoss ? 4.5 : 0,
    name: customName || (isBoss ? `Wave ${w} 임원진` : '잡몹'),
    emoji: isBoss ? (w === 30 && state.challenger ? '😈' : '👔') : mobEmojis[(w - 1) % mobEmojis.length],
    slowTimer: 0,
    stunTimer: 0,
    hitFlash: 0,
    rewardGold: isBoss ? 120 + w * 12 : 5 + Math.floor(w * 0.6),
  });
}

function spawnBoss(w) {
  if (w === 30 && state.challenger) {
    showBanner(`😈 [${state.challenger.name}]의 덱이 최종 보스로 강림!`);
    spawnEnemy(true, `${state.challenger.name}의 덱`);
  } else {
    const label = w === 30 ? '최종 보스: 월요일 아침 9시' : `Wave ${w} 지옥 보스`;
    showBanner(`⚠️ 보스 출현: ${label}!`);
    spawnEnemy(true, label);
  }
}

// ==========================================
// 유닛 생성, 가챠, 합성, 신화 각성
// ==========================================
function pickRandomUnitByTier(tier) {
  const pool = Object.values(UNITS).filter((u) => u.tier === tier && (tier !== 'MYTHIC' || u.id !== 'godlife'));
  return pool[Math.floor(Math.random() * pool.length)];
}

function spawnUnitRandom(tier, forcedId = null) {
  const emptyIndices = state.grid.map((v, i) => (v === null ? i : -1)).filter((i) => i !== -1);
  if (emptyIndices.length === 0) {
    showBanner('⚠️ 전장이 꽉 찼습니다! 유닛을 합치거나 판매하세요.');
    return false;
  }
  const idx = emptyIndices[Math.floor(Math.random() * emptyIndices.length)];
  const def = forcedId ? UNITS[forcedId] : pickRandomUnitByTier(tier);
  const shinyChance = 0.03 + getRelicBonus('relic_shiny') / 100;
  const isShiny = Math.random() < shinyChance;

  state.grid[idx] = {
    uid: Math.random().toString(36).slice(2, 9),
    defId: def.id,
    tier: def.tier,
    shiny: isShiny,
    cd: 0,
    totalDmg: 0,
    popAnim: 1.0,
  };

  if (def.tier === 'MYTHIC') {
    state.stats.mythicCount++;
    state.shakeTimer = 0.45;
    SFX.play('mythic');
    showBanner(`👑 신화 소환! [${def.name}] 강림!!`);
  } else if (def.tier === 'SSR') {
    SFX.play('ssr');
    showBanner(`🌟 전설 등장! [${def.name}]`);
  } else {
    SFX.play('pop');
  }

  if (isShiny) {
    showBanner(`✨ 황금 이로치 [${def.name}] 당첨! (공격력 +35%)`);
  }

  checkMythicRecipes();
  updateHUD();
  return true;
}

function doNormalGacha() {
  if (!state.running) return;
  if (state.gold < state.normalCost) {
    showBanner('💰 골드가 부족합니다!');
    SFX.play('fail');
    return;
  }
  const emptyCount = state.grid.filter((x) => x === null).length;
  if (emptyCount === 0) {
    showBanner('⚠️ 빈 칸이 없습니다! 같은 유닛을 드래그해 합치세요.');
    return;
  }
  state.gold -= state.normalCost;
  state.normalCost += 4; // 뽑을수록 인건비 상승
  const r = Math.random();
  let tier = 'N';
  if (r < 0.04) tier = 'SR';
  else if (r < 0.23) tier = 'R';
  spawnUnitRandom(tier);
}

// ==========================================
// 등급별 +10강 강화 시스템
// ==========================================
function getEnhanceInfo(tier) {
  const lvl = state.tierEnh[tier] || 0;
  const baseGold = { N: 40, R: 75, SR: 140, SSR: 260, MYTHIC: 450 }[tier];
  const discount = Math.min(0.6, getRelicBonus('relic_enh') / 100);
  const costGold = Math.floor(baseGold * Math.pow(1.38, lvl) * (1 - discount));
  const successRate = lvl < 3 ? 1.0 : Math.max(0.35, 1.0 - (lvl - 2) * 0.09);
  return { lvl, costGold, successRate };
}

function enhanceTier(tier) {
  if (!state.running || state.paused) return;
  const { lvl, costGold, successRate } = getEnhanceInfo(tier);
  if (lvl >= 10) {
    showBanner(`👑 [${TIER_META[tier].label}] 이미 최고 10강입니다!`);
    return;
  }
  if (state.gold < costGold) {
    showBanner(`💰 강화 골드 부족! (${costGold}G 필요)`);
    SFX.play('fail');
    return;
  }
  state.gold -= costGold;
  if (Math.random() < successRate) {
    state.tierEnh[tier] = lvl + 1;
    SFX.play(lvl + 1 >= 7 ? 'ssr' : 'merge');
    showBanner(`🔨 [${TIER_META[tier].label}] +${lvl + 1}강 성공! (공격력 +${(lvl + 1) * 24}%)`);
  } else {
    state.fury = Math.min(100, state.fury + 8);
    SFX.play('fail');
    showBanner(`💥 [${TIER_META[tier].label}] +${lvl + 1}강 실패! (분노 +8%)`);
  }
  updateHUD();
}

function doGambleGacha() {
  if (!state.running) return;
  const isAwakened = state.fury >= 100;
  if (!isAwakened && state.luck < 1) {
    showBanner('🎲 행운석이 부족합니다!');
    SFX.play('fail');
    return;
  }
  const emptyCount = state.grid.filter((x) => x === null).length;
  if (emptyCount === 0) {
    showBanner('⚠️ 빈 칸이 없습니다! 합치거나 판매 후 뽑으세요.');
    return;
  }

  if (isAwakened) {
    state.fury = 0;
    state.stats.gambleTries++;
    state.stats.gambleSuccess++;
    const tier = Math.random() < 0.28 ? 'MYTHIC' : 'SSR';
    spawnUnitRandom(tier, tier === 'MYTHIC' && Math.random() < 0.35 ? 'godlife' : null);
    updateHUD();
    return;
  }

  state.luck -= 1;
  state.stats.gambleTries++;

  const bonus = getRelicBonus('relic_gamble') / 100 + (state.mutator.gambleBonus || 0);
  const roll = Math.random();

  if (roll < 0.06 + bonus * 0.4) {
    // 대박 신화
    state.stats.gambleSuccess++;
    spawnUnitRandom('MYTHIC', Math.random() < 0.4 ? 'godlife' : null);
  } else if (roll < 0.18 + bonus) {
    // 전설
    state.stats.gambleSuccess++;
    spawnUnitRandom('SSR');
  } else if (roll < 0.42 + bonus) {
    // 영웅
    state.stats.gambleSuccess++;
    spawnUnitRandom('SR');
  } else {
    // 억까 꽝 -> 분노 게이지 적립
    const furyAdd = Math.round(22 * (state.mutator.furyMult || 1));
    state.fury = Math.min(100, state.fury + furyAdd);
    SFX.play('fail');
    showBanner(`😭 억까 당함! 분노 게이지 +${furyAdd}%`);
  }
  updateHUD();
}

function tryMergeOrSwap(fromIdx, toIdx) {
  if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0) return;
  const a = state.grid[fromIdx];
  const b = state.grid[toIdx];
  if (!a) return;

  if (!b) {
    state.grid[toIdx] = a;
    state.grid[fromIdx] = null;
    state.selectedCell = toIdx;
    SFX.play('pop');
  } else if (a.defId === b.defId && a.tier === b.tier && a.tier !== 'MYTHIC') {
    const nextTierIdx = TIER_ORDER.indexOf(a.tier) + 1;
    const nextTier = TIER_ORDER[nextTierIdx];
    const nextDef = pickRandomUnitByTier(nextTier);
    const keepShiny = a.shiny || b.shiny || Math.random() < 0.05;

    state.grid[toIdx] = {
      uid: Math.random().toString(36).slice(2, 9),
      defId: nextDef.id,
      tier: nextTier,
      shiny: keepShiny,
      cd: 0,
      totalDmg: a.totalDmg + b.totalDmg,
      popAnim: 1.3,
    };
    state.grid[fromIdx] = null;
    state.selectedCell = toIdx;

    if (nextTier === 'MYTHIC') {
      state.stats.mythicCount++;
      state.shakeTimer = 0.4;
      SFX.play('mythic');
      showBanner(`👑 합성 대박! 신화 [${nextDef.name}] 탄생!`);
    } else if (nextTier === 'SSR') {
      SFX.play('ssr');
      showBanner(`🌟 합성 성공! [${nextDef.name}]`);
    } else {
      SFX.play('merge');
    }
  } else {
    // 위치 스왑
    state.grid[toIdx] = a;
    state.grid[fromIdx] = b;
    state.selectedCell = toIdx;
    SFX.play('pop');
  }
  checkMythicRecipes();
  updateHUD();
}

function getReadyRecipe() {
  const onBoardIds = state.grid.filter(Boolean).map((u) => u.defId);
  for (const rec of MYTHIC_RECIPES) {
    if (rec.ingredients.every((ing) => onBoardIds.includes(ing))) {
      return rec;
    }
  }
  return null;
}

function checkMythicRecipes() {
  const ready = getReadyRecipe();
  const btn = document.getElementById('mythicCraftBtn');
  if (ready) {
    btn.classList.remove('hidden');
    document.getElementById('mythicCraftName').textContent = `[${ready.title}]`;
  } else {
    btn.classList.add('hidden');
  }
}

function craftReadyMythic() {
  const ready = getReadyRecipe();
  if (!ready) return;
  let targetIdx = -1;
  ready.ingredients.forEach((ing) => {
    const idx = state.grid.findIndex((u) => u && u.defId === ing);
    if (idx !== -1) {
      if (targetIdx === -1) targetIdx = idx;
      state.grid[idx] = null;
    }
  });
  if (targetIdx !== -1) {
    const def = UNITS[ready.target];
    state.grid[targetIdx] = {
      uid: Math.random().toString(36).slice(2, 9),
      defId: def.id,
      tier: 'MYTHIC',
      shiny: false,
      cd: 0,
      totalDmg: 0,
      popAnim: 1.5,
    };
    state.stats.mythicCount++;
    state.shakeTimer = 0.5;
    SFX.play('mythic');
    showBanner(`✨ 신화 각성 완료!! [${def.name}]`);
    checkMythicRecipes();
    updateHUD();
  }
}

// ==========================================
// 시너지 & 전투력 계산
// ==========================================
function getActiveSynergies() {
  const counts = {};
  const seenDef = new Set();
  state.grid.forEach((u) => {
    if (!u || seenDef.has(u.defId)) return;
    seenDef.add(u.defId);
    const syn = UNITS[u.defId].synergy;
    counts[syn] = (counts[syn] || 0) + 1;
  });
  return counts;
}

function calcTotalPower() {
  let power = 0;
  state.grid.forEach((u) => {
    if (!u) return;
    const def = UNITS[u.defId];
    const enhLvl = state.tierEnh[u.tier] || 0;
    const enhMult = (1 + enhLvl * 0.24) * (1 + enhLvl * 0.05);
    const base = def.dmg * def.atkSpeed * TIER_META[u.tier].powerMult * 12 * enhMult;
    power += base * (u.shiny ? 1.35 : 1);
  });
  return Math.floor(power);
}

// ==========================================
// 60fps 업데이트 & 렌더링 루프
// ==========================================
function cellCenter(idx) {
  const r = Math.floor(idx / 4);
  const c = idx % 4;
  const { gridX, gridY, cellSize } = state.layout;
  return {
    x: gridX + c * cellSize + cellSize / 2,
    y: gridY + r * cellSize + cellSize / 2,
  };
}

function getNeighborIndices(idx) {
  const r = Math.floor(idx / 4);
  const c = idx % 4;
  const res = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = r + dr, nc = c + dc;
      if (nr >= 0 && nr < 4 && nc >= 0 && nc < 4) res.push(nr * 4 + nc);
    }
  }
  return res;
}

function gameLoop(ts) {
  const rawDt = state.lastTime ? Math.min(0.05, (ts - state.lastTime) / 1000) : 0.016;
  state.lastTime = ts;

  if (state.running && !state.paused) {
    const dt = rawDt * state.speed * 1.75; // 1.4배 대비 1.25배 더 빠른 1.75x 쾌속 템포
    updateGame(dt);
  }
  renderGame();
  requestAnimationFrame(gameLoop);
}

function updateGame(dt) {
  if (state.invincibleTimer > 0) state.invincibleTimer -= dt;
  if (state.shakeTimer > 0) state.shakeTimer -= dt;

  // 웨이브 스폰 (고난이도 빠른 물량)
  const spawnInterval = Math.max(0.42, 0.62 - state.wave * 0.007);
  if (state.waveSpawned < state.waveTotalToSpawn) {
    state.spawnAccum += dt;
    if (state.spawnAccum >= spawnInterval) {
      state.spawnAccum = 0;
      state.waveSpawned++;
      spawnEnemy(false);
    }
  } else if (state.enemies.length === 0 && !state.earlyClearTriggered && state.waveTimer > 1.2) {
    state.earlyClearTriggered = true;
    state.waveTimer = 0.7;
    state.gold += 15;
    showBanner(`⚡ 웨이브 조기 소탕! +15G`);
  }

  // 웨이브 타이머
  state.waveTimer -= dt;
  if (state.waveTimer <= 0) {
    const aliveBoss = state.enemies.find((e) => e.isBoss);
    if (aliveBoss) {
      state.enemies = state.enemies.filter((e) => !e.isBoss);
      damageBase(state.wave === 30 ? 12 : 5);
      if (!state.running) return;
    }

    if (state.wave >= state.maxWaves) {
      endGame(true);
      return;
    } else {
      const synCounts = getActiveSynergies();
      const capBonus = (synCounts['자본주의'] || 0) >= 2 ? 1.3 : 1;
      const relicWaveMult = 1 + (getRelicBonus('relic_wavegold') + getRelicBonus('relic_crown') + getTotalRelicLevel() * 0.5) / 100;
      const waveGold = Math.floor((45 + state.wave * 11) * capBonus * relicWaveMult);
      state.gold += waveGold;
      state.luck += state.wave % 2 === 0 ? 2 : 1;
      SFX.play('coin');
      setupWave(state.wave + 1);
    }
  }

  // 적 이동 & 보스 스킬 & 과밀 데미지
  const pts = state.layout.trackPts;
  for (let i = state.enemies.length - 1; i >= 0; i--) {
    const e = state.enemies[i];
    if (e.hitFlash > 0) e.hitFlash -= dt;
    if (e.stunTimer > 0) {
      e.stunTimer -= dt;
      continue;
    }
    if (e.isBoss) {
      e.skillCd -= dt;
      if (e.skillCd <= 0) {
        e.skillCd = 4.5;
        spawnEnemy(false);
        spawnEnemy(false);
        spawnEnemy(false);
        state.floatTexts.push({ x: e.x, y: e.y - 32, text: '⚡추가업무 3배 투하!', color: '#fb7185', life: 1.0 });
      }
    }
    const spd = e.speed * (e.slowTimer > 0 ? 0.65 : 1);
    if (e.slowTimer > 0) e.slowTimer -= dt;

    const target = pts[(e.seg + 1) % 4];
    const dx = target.x - e.x;
    const dy = target.y - e.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= spd * dt) {
      e.x = target.x;
      e.y = target.y;
      e.seg = (e.seg + 1) % 4;
    } else {
      e.x += (dx / dist) * spd * dt;
      e.y += (dy / dist) * spd * dt;
    }
  }

  // 적 28마리 초과 시 기지 체력 감소
  if (state.enemies.length >= 28) {
    state._crowdDmg = (state._crowdDmg || 0) + dt;
    if (state._crowdDmg >= 0.6) {
      state._crowdDmg = 0;
      damageBase(1);
      if (!state.running) return;
    }
  }

  // 유닛 공격 (등급 강화 + 12종 유물 + 컬렉션 누적 보너스 반영)
  const synCounts = getActiveSynergies();
  const relicAtkBonus = (getRelicBonus('relic_atk') + getRelicBonus('relic_crown') + getTotalRelicLevel()) / 100;
  const relicSpdBonus = (getRelicBonus('relic_spd') + getRelicBonus('relic_crown')) / 100;
  const relicCritBonus = getRelicBonus('relic_crit') / 100;
  const synAtkBonus = ((synCounts['야근족'] || 0) >= 3 ? 0.25 : 0) + ((synCounts['사무기기'] || 0) >= 3 ? 0.2 : 0) + relicAtkBonus;
  const synSpdBonus = ((synCounts['카페인이즈'] || 0) >= 3 ? 0.22 : 0) + relicSpdBonus;

  state.grid.forEach((u, idx) => {
    if (!u) return;
    if (u.popAnim > 0) u.popAnim = Math.max(0, u.popAnim - dt * 4);
    const def = UNITS[u.defId];
    const enhLvl = state.tierEnh[u.tier] || 0;

    // 주변 공속 오라 계산
    let auraSpd = 0;
    getNeighborIndices(idx).forEach((ni) => {
      const nu = state.grid[ni];
      if (nu && UNITS[nu.defId].auraSpd) auraSpd += UNITS[nu.defId].auraSpd;
    });

    const feverMult = state.invincibleTimer > 0 ? 2 : 1;
    const totalSpd = def.atkSpeed * (1 + synSpdBonus + auraSpd + enhLvl * 0.05) * (state.mutator.spdMult || 1) * feverMult;

    u.cd -= dt;
    if (u.cd <= 0 && state.enemies.length > 0) {
      const pos = cellCenter(idx);
      let target = null;
      let bestDist = Infinity;
      for (const e of state.enemies) {
        const d = Math.hypot(e.x - pos.x, e.y - pos.y);
        if (d <= def.range && d < bestDist) {
          bestDist = d;
          target = e;
        }
      }
      if (target) {
        u.cd = 1 / totalSpd;
        const dmgBase = def.dmg * (1 + synAtkBonus) * (1 + enhLvl * 0.24) * (u.shiny ? 1.35 : 1);
        const critChance = (def.crit || 0) + relicCritBonus;
        const isCrit = critChance > 0 && Math.random() < critChance;
        const finalDmg = Math.floor(dmgBase * (isCrit ? 2.2 : 1));

        state.projectiles.push({
          x: pos.x, y: pos.y, target, dmg: finalDmg, isCrit,
          color: def.projColor, speed: 520, ownerUnit: u, def
        });
      }
    }
  });

  // 투사체 이동 & 적중
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const p = state.projectiles[i];
    if (!state.enemies.includes(p.target)) {
      state.projectiles.splice(i, 1);
      continue;
    }
    const dx = p.target.x - p.x;
    const dy = p.target.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d <= p.speed * dt + 6) {
      applyHit(p);
      state.projectiles.splice(i, 1);
    } else {
      p.x += (dx / d) * p.speed * dt;
      p.y += (dy / d) * p.speed * dt;
    }
  }

  // 플로팅 텍스트, 파티클, 충격파, 번개
  for (let i = state.floatTexts.length - 1; i >= 0; i--) {
    const f = state.floatTexts[i];
    f.y -= 28 * dt;
    f.life -= dt;
    if (f.life <= 0) state.floatTexts.splice(i, 1);
  }
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const pt = state.particles[i];
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.life -= dt;
    if (pt.life <= 0) state.particles.splice(i, 1);
  }
  for (let i = state.shockwaves.length - 1; i >= 0; i--) {
    const sw = state.shockwaves[i];
    sw.r += (sw.maxR - sw.r) * Math.min(1, dt * 12);
    sw.life -= dt;
    if (sw.life <= 0) state.shockwaves.splice(i, 1);
  }
  for (let i = state.lightnings.length - 1; i >= 0; i--) {
    state.lightnings[i].life -= dt;
    if (state.lightnings[i].life <= 0) state.lightnings.splice(i, 1);
  }

  updateHUD();
}

function applyHit(p) {
  const { target, dmg, isCrit, def, ownerUnit } = p;
  const hitList = [target];

  if (def.splash) {
    state.shockwaves.push({ x: target.x, y: target.y, r: 8, maxR: def.splash, color: p.color, life: 0.22 });
    state.enemies.forEach((e) => {
      if (e !== target && Math.hypot(e.x - target.x, e.y - target.y) <= def.splash) {
        hitList.push(e);
      }
    });
  }

  if (def.chain) {
    const pts = [{ x: target.x, y: target.y }];
    let last = target;
    for (let c = 0; c < def.chain; c++) {
      const next = state.enemies.find((e) => !hitList.includes(e) && Math.hypot(e.x - last.x, e.y - last.y) <= 130);
      if (!next) break;
      hitList.push(next);
      pts.push({ x: next.x, y: next.y });
      last = next;
    }
    if (pts.length > 1) {
      state.lightnings.push({ pts, color: p.color, life: 0.16 });
    }
  }

  hitList.forEach((e) => {
    e.hp -= dmg;
    e.hitFlash = 0.08;
    ownerUnit.totalDmg += dmg;
    if (def.slow) e.slowTimer = 1.5;
    if (def.stun && Math.random() < 0.25) e.stunTimer = def.stun;
  });

  if (def.goldOnHit && Math.random() < 0.25) {
    state.gold += def.goldOnHit;
  }

  state.floatTexts.push({
    x: target.x + (Math.random() - 0.5) * 14,
    y: target.y - 12,
    text: isCrit ? `💥${dmg}` : `${dmg}`,
    color: isCrit ? '#fde047' : '#ffffff',
    life: 0.55,
  });

  for (let k = 0; k < 4; k++) {
    state.particles.push({
      x: target.x, y: target.y,
      vx: (Math.random() - 0.5) * 90, vy: (Math.random() - 0.5) * 90,
      color: p.color, life: 0.25
    });
  }

  // 사망 처리
  const mobGoldMult = 1 + (getRelicBonus('relic_mobgold') + getRelicBonus('relic_crown') + getTotalRelicLevel() * 0.5) / 100;
  for (let i = state.enemies.length - 1; i >= 0; i--) {
    const e = state.enemies[i];
    if (e.hp <= 0) {
      state.gold += Math.floor(e.rewardGold * mobGoldMult);
      if (e.isBoss) {
        state.luck += 2;
        showBanner(`🎉 [${e.name}] 격파! +${e.rewardGold}G & 🎲+2`);
        SFX.play('coin');
      }
      state.enemies.splice(i, 1);
    }
  }
}

function damageBase(amt) {
  if (state.invincibleTimer > 0) return;
  state.hp = Math.max(0, state.hp - amt);
  state.shakeTimer = 0.25;
  if (state.hp <= 3 && !state.sosUsed && state.running) {
    state.paused = true;
    document.getElementById('sosModal').classList.remove('hidden');
    return;
  }
  if (state.hp <= 0) {
    endGame(false);
  }
}

// ==========================================
// 캔버스 렌더링
// ==========================================
function renderGame() {
  const { w, h, gridX, gridY, cellSize, gridW, trackPts } = state.layout;
  ctx.clearRect(0, 0, w, h);

  ctx.save();
  if (state.shakeTimer > 0) {
    ctx.translate((Math.random() - 0.5) * 7, (Math.random() - 0.5) * 7);
  }

  // 1. 외곽 트랙 경로
  if (trackPts.length === 4) {
    ctx.strokeStyle = state.invincibleTimer > 0 ? '#facc15' : '#1e293b';
    ctx.lineWidth = 18;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(trackPts[0].x, trackPts[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(trackPts[i].x, trackPts[i].y);
    ctx.closePath();
    ctx.stroke();

    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 8]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // 2. 4x4 그리드
  for (let i = 0; i < 16; i++) {
    const r = Math.floor(i / 4);
    const c = i % 4;
    const x = gridX + c * cellSize;
    const y = gridY + r * cellSize;
    const isSel = state.selectedCell === i;

    ctx.fillStyle = isSel ? '#1e3a8a' : '#0f172a';
    ctx.strokeStyle = isSel ? '#60a5fa' : '#1e293b';
    ctx.lineWidth = isSel ? 2.5 : 1.5;
    roundRect(ctx, x + 3, y + 3, cellSize - 6, cellSize - 6, 10);
    ctx.fill();
    ctx.stroke();

    const u = state.grid[i];
    if (u && (!state.dragInfo || state.dragInfo.fromIdx !== i)) {
      drawUnitAt(u, x + cellSize / 2, y + cellSize / 2, cellSize);
    }
  }

  // 선택된 유닛 사거리 표시
  if (state.selectedCell >= 0 && state.grid[state.selectedCell]) {
    const u = state.grid[state.selectedCell];
    const center = cellCenter(state.selectedCell);
    ctx.strokeStyle = 'rgba(96, 165, 250, 0.35)';
    ctx.fillStyle = 'rgba(96, 165, 250, 0.08)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(center.x, center.y, UNITS[u.defId].range, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // 3. 적 렌더링 (더 크고 명확한 게임 몹 비주얼)
  state.enemies.forEach((e) => {
    const rad = e.isBoss ? 26 : 16;

    // 바닥 그림자
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(e.x, e.y + rad * 0.72, rad * 0.85, rad * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();

    // 몹 본체 오라/테두리
    ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : e.isBoss ? '#7f1d1d' : '#1e293b';
    ctx.strokeStyle = e.isBoss ? '#f43f5e' : e.slowTimer > 0 ? '#38bdf8' : '#64748b';
    ctx.lineWidth = e.isBoss ? 3 : 2;
    ctx.beginPath();
    ctx.arc(e.x, e.y, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.font = `${e.isBoss ? 32 : 21}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(e.emoji, e.x, e.y + 1);

    // 기절 이펙트
    if (e.stunTimer > 0) {
      ctx.font = '13px sans-serif';
      ctx.fillText('💫', e.x, e.y - rad - 13);
    }

    // 선명한 HP 바
    const bw = e.isBoss ? 52 : 32;
    const ratio = Math.max(0, e.hp / e.maxHp);
    ctx.fillStyle = '#020617';
    ctx.fillRect(e.x - bw / 2 - 1, e.y - rad - 9, bw + 2, 6);
    ctx.fillStyle = e.isBoss ? '#fb7185' : '#22c55e';
    ctx.fillRect(e.x - bw / 2, e.y - rad - 8, bw * ratio, 4);
  });

  // 4. 충격파, 체인 번개, 투사체, 파티클
  state.shockwaves.forEach((sw) => {
    ctx.save();
    ctx.globalAlpha = Math.max(0, sw.life * 4);
    ctx.strokeStyle = sw.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  });

  state.lightnings.forEach((ln) => {
    ctx.save();
    ctx.globalAlpha = Math.max(0, ln.life * 6);
    ctx.strokeStyle = ln.color;
    ctx.lineWidth = 3;
    ctx.shadowColor = ln.color;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ln.pts.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x + (Math.random() - 0.5) * 10, pt.y + (Math.random() - 0.5) * 10);
    });
    ctx.stroke();
    ctx.restore();
  });

  state.projectiles.forEach((p) => {
    ctx.save();
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 8;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.isCrit ? 6 : 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  state.particles.forEach((pt) => {
    ctx.globalAlpha = Math.max(0, pt.life * 4);
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x - 2, pt.y - 2, 4, 4);
    ctx.globalAlpha = 1;
  });

  // 5. 플로팅 데미지
  state.floatTexts.forEach((f) => {
    ctx.globalAlpha = Math.max(0, f.life * 1.8);
    ctx.fillStyle = f.color;
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(f.text, f.x, f.y);
    ctx.globalAlpha = 1;
  });

  // 6. 드래그 중인 유닛 + 합성 가능 칸 하이라이트
  if (state.dragInfo) {
    const dragU = state.grid[state.dragInfo.fromIdx];
    if (dragU) {
      const hoverIdx = getCellAt(state.dragInfo.x, state.dragInfo.y);
      // 같은 유닛이 있는 칸을 밝은 초록/금색 테두리로 강조
      for (let i = 0; i < 16; i++) {
        if (i === state.dragInfo.fromIdx) continue;
        const targetU = state.grid[i];
        if (targetU && targetU.defId === dragU.defId && targetU.tier === dragU.tier && targetU.tier !== 'MYTHIC') {
          const r = Math.floor(i / 4);
          const c = i % 4;
          const x = gridX + c * cellSize;
          const y = gridY + r * cellSize;
          const isHover = hoverIdx === i;
          ctx.save();
          ctx.strokeStyle = isHover ? '#fde047' : '#4ade80';
          ctx.lineWidth = isHover ? 4 : 2.5;
          ctx.fillStyle = isHover ? 'rgba(250, 204, 21, 0.25)' : 'rgba(74, 222, 128, 0.14)';
          roundRect(ctx, x + 2, y + 2, cellSize - 4, cellSize - 4, 10);
          ctx.fill();
          ctx.stroke();
          if (isHover) {
            ctx.fillStyle = '#fde047';
            ctx.font = 'bold 11px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('✨합성!', x + cellSize / 2, y + 12);
          }
          ctx.restore();
        }
      }
      drawUnitAt(dragU, state.dragInfo.x, state.dragInfo.y, cellSize * 1.18);
    }
  }

  ctx.restore();
}

function drawUnitAt(u, cx, cy, size) {
  const meta = TIER_META[u.tier];
  const def = UNITS[u.defId];
  const scale = 1 + (u.popAnim || 0) * 0.25;
  const r = (size * 0.43) * scale;

  const tierInner = {
    N: '#475569',
    R: '#0284c7',
    SR: '#7e22ce',
    SSR: '#ca8a04',
    MYTHIC: '#e11d48',
  }[u.tier];

  ctx.save();
  ctx.shadowColor = u.shiny ? '#fde047' : meta.glow;
  ctx.shadowBlur = u.tier === 'MYTHIC' || u.shiny ? 18 : 10;

  // 고대비 게임 아이콘 카드 배경
  const grad = ctx.createRadialGradient(cx, cy - r * 0.25, 2, cx, cy, r);
  grad.addColorStop(0, tierInner);
  grad.addColorStop(1, meta.bg);
  ctx.fillStyle = grad;

  ctx.strokeStyle = u.shiny ? '#fde047' : meta.color;
  ctx.lineWidth = u.tier === 'MYTHIC' || u.shiny ? 3.2 : 2.5;

  if (u.tier === 'MYTHIC' || u.tier === 'SSR') {
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const ang = (Math.PI / 3) * k - Math.PI / 2;
      const px = cx + Math.cos(ang) * r;
      const py = cy + Math.sin(ang) * r;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    roundRect(ctx, cx - r, cy - r, r * 2, r * 2, 12);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // 내측 하이라이트 링 (아이콘 입체감)
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1;
  roundRect(ctx, cx - r + 3, cy - r + 3, (r - 3) * 2, (r - 3) * 2, 9);
  ctx.stroke();
  ctx.restore();

  // 더 크고 뚜렷한 아이콘
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.95)';
  ctx.shadowBlur = 6;
  ctx.font = `${Math.floor(size * 0.54 * scale)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(def.emoji, cx, cy - 3);
  ctx.restore();

  // 하단 고가시성 등급 알약 뱃지
  const badgeText = u.shiny ? `✨${u.tier}` : u.tier;
  const bw = badgeText.length * 6.5 + 11;
  ctx.fillStyle = '#020617';
  roundRect(ctx, cx - bw / 2, cy + r - 11, bw, 13, 6);
  ctx.fill();
  ctx.strokeStyle = meta.color;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.fillStyle = u.shiny ? '#fde047' : meta.color;
  ctx.font = 'bold 9.5px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, cx, cy + r - 4.5);

  // 등급 강화 +X 뱃지 (우상단)
  const enhLvl = state.tierEnh[u.tier] || 0;
  if (enhLvl > 0) {
    ctx.fillStyle = '#dc2626';
    roundRect(ctx, cx + r - 18, cy - r - 2, 20, 12, 5);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 9px sans-serif';
    ctx.fillText(`+${enhLvl}`, cx + r - 8, cy - r + 4.5);
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ==========================================
// 포인터 입력 (클릭 선택 + 드래그 이동/합성)
// ==========================================
function getCellAt(px, py) {
  const { gridX, gridY, cellSize } = state.layout;
  const c = Math.floor((px - gridX) / cellSize);
  const r = Math.floor((py - gridY) / cellSize);
  if (c >= 0 && c < 4 && r >= 0 && r < 4) return r * 4 + c;
  return -1;
}

function getPointerPos(ev) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = rect.width ? (state.layout.w / rect.width) : 1;
  const scaleY = rect.height ? (state.layout.h / rect.height) : 1;
  return {
    x: (ev.clientX - rect.left) * scaleX,
    y: (ev.clientY - rect.top) * scaleY
  };
}

canvas.addEventListener('pointerdown', (ev) => {
  if (!state.running || state.paused) return;
  const pos = getPointerPos(ev);
  const idx = getCellAt(pos.x, pos.y);
  if (idx !== -1 && state.grid[idx]) {
    state.selectedCell = idx;
    state.dragInfo = { fromIdx: idx, x: pos.x, y: pos.y };
    canvas.setPointerCapture(ev.pointerId);
    updateHUD();
  } else {
    state.selectedCell = -1;
    updateHUD();
  }
});

canvas.addEventListener('pointermove', (ev) => {
  if (!state.dragInfo) return;
  const pos = getPointerPos(ev);
  state.dragInfo.x = pos.x;
  state.dragInfo.y = pos.y;
});

canvas.addEventListener('pointerup', (ev) => {
  if (!state.dragInfo) return;
  const pos = getPointerPos(ev);
  const toIdx = getCellAt(pos.x, pos.y);
  const fromIdx = state.dragInfo.fromIdx;
  state.dragInfo = null;
  if (toIdx !== -1 && toIdx !== fromIdx) {
    tryMergeOrSwap(fromIdx, toIdx);
  }
});

// ==========================================
// HUD & UI 업데이트
// ==========================================
function initEnhancementBar() {
  const enhBar = document.getElementById('enhBar');
  enhBar.innerHTML = '';
  TIER_ORDER.forEach((tier) => {
    const meta = TIER_META[tier];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'enh-btn';
    btn.dataset.tier = tier;
    btn.style.borderColor = meta.color;
    btn.innerHTML = `<span class="enh-lvl" style="color:${meta.color}"></span><span class="enh-cost"></span>`;
    btn.addEventListener('click', () => enhanceTier(tier));
    enhBar.appendChild(btn);
  });
}

function updateEnhancementBar() {
  const enhBar = document.getElementById('enhBar');
  if (enhBar.children.length === 0) initEnhancementBar();
  TIER_ORDER.forEach((tier, i) => {
    const btn = enhBar.children[i];
    const { lvl, costGold, successRate } = getEnhanceInfo(tier);
    const meta = TIER_META[tier];
    const shortName = tier === 'MYTHIC' ? '신화' : tier;
    btn.className = `enh-btn ${lvl >= 10 ? 'maxed' : ''}`;
    btn.style.borderColor = lvl >= 10 ? '#facc15' : meta.color;
    btn.title = `${meta.label} 등급 강화 (성공률 ${Math.round(successRate * 100)}%, 공격력 +24%/강)`;
    btn.children[0].textContent = `${shortName} +${lvl}`;
    btn.children[1].textContent = lvl >= 10 ? 'MAX' : `${costGold}G`;
  });
}

function updateHUD() {
  document.getElementById('waveText').textContent = `WAVE ${state.wave}/${state.maxWaves}`;
  const sec = Math.max(0, Math.ceil(state.waveTimer));
  document.getElementById('timerText').textContent = `00:${sec < 10 ? '0' : ''}${sec}`;

  const eCount = state.enemies.length;
  document.getElementById('enemyCountText').textContent = `${eCount}/28`;
  document.getElementById('enemyCountPill').classList.toggle('danger', eCount >= 22);

  document.getElementById('hpText').textContent = state.hp;
  document.getElementById('goldText').textContent = state.gold;
  document.getElementById('luckText').textContent = state.luck;
  document.getElementById('powerText').textContent = calcTotalPower().toLocaleString();

  document.getElementById('furyText').textContent = `${state.fury}%`;
  document.getElementById('furyFill').style.width = `${state.fury}%`;
  document.getElementById('normalCostText').textContent = state.normalCost;

  const gambleBtn = document.getElementById('gambleGachaBtn');
  if (state.fury >= 100) {
    gambleBtn.classList.add('awakened');
    document.getElementById('gambleTitleText').textContent = '🔥 확정 각성 뽑기';
    document.getElementById('gambleCostText').textContent = '무료! (SSR~신화 100%)';
  } else {
    gambleBtn.classList.remove('awakened');
    document.getElementById('gambleTitleText').textContent = '🎲 인생 도박';
    document.getElementById('gambleCostText').textContent = '행운석 1개 (대박/억까)';
  }

  // 보스 HP 바
  const boss = state.enemies.find((e) => e.isBoss);
  const bossWrap = document.getElementById('bossBarWrap');
  if (boss) {
    bossWrap.classList.remove('hidden');
    document.getElementById('bossNameText').textContent = `⚠️ ${boss.name} (${Math.ceil(boss.hp).toLocaleString()})`;
    document.getElementById('bossHpFill').style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;
  } else {
    bossWrap.classList.add('hidden');
  }

  // 5단계 등급 10강 강화 바 갱신
  updateEnhancementBar();

  // 시너지 칩 (내용 변경 시에만 DOM 갱신)
  const synCounts = getActiveSynergies();
  const synKey = Object.entries(SYNERGIES).map(([n, info]) => `${n}:${synCounts[n] || 0}`).join('|');
  const synBar = document.getElementById('synergyBar');
  if (synBar.dataset.lastKey !== synKey) {
    synBar.dataset.lastKey = synKey;
    synBar.innerHTML = '';
    Object.entries(SYNERGIES).forEach(([name, info]) => {
      const cnt = synCounts[name] || 0;
      const active = cnt >= info.need;
      const chip = document.createElement('div');
      chip.className = `syn-chip ${active ? 'active' : ''}`;
      chip.textContent = `${name} (${cnt}/${info.need})`;
      chip.title = info.desc;
      synBar.appendChild(chip);
    });
  }

  // 선택된 유닛 정보
  const ud = document.getElementById('unitDetailBar');
  if (state.selectedCell >= 0 && state.grid[state.selectedCell]) {
    const u = state.grid[state.selectedCell];
    const def = UNITS[u.defId];
    ud.classList.remove('hidden');
    document.getElementById('udEmoji').textContent = def.emoji;
    document.getElementById('udName').textContent = `${u.shiny ? '✨' : ''}${def.name} [${TIER_META[u.tier].label}]`;
    document.getElementById('udDesc').textContent = `${def.desc} (누적딜 ${Math.floor(u.totalDmg).toLocaleString()})`;
    document.getElementById('sellGoldText').textContent = TIER_META[u.tier].sellGold;
  } else {
    ud.classList.add('hidden');
  }
}

let bannerTimeout = null;
function showBanner(msg) {
  const el = document.getElementById('bannerToast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(bannerTimeout);
  bannerTimeout = setTimeout(() => el.classList.add('hidden'), 2400);
}

function showCopyToast(msg) {
  const el = document.getElementById('copyToast');
  el.textContent = msg;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 2000);
}

// ==========================================
// 게임 종료 & 영수증 & 카톡 도전장
// ==========================================
function endGame(victory) {
  state.running = false;
  state.paused = false;

  // 티켓 보상 지급 (30웨이브 기준 스케일링)
  const rewardTickets = victory ? 35 : Math.max(5, Math.floor(state.wave * 1.5));
  state.save.metaTickets += rewardTickets;
  writeSave();

  let mvpUnit = null;
  state.grid.forEach((u) => {
    if (u && (!mvpUnit || u.totalDmg > mvpUnit.totalDmg)) mvpUnit = u;
  });

  const power = calcTotalPower();
  const rate = state.stats.gambleTries > 0
    ? Math.round((state.stats.gambleSuccess / state.stats.gambleTries) * 100)
    : 0;

  const receiptStats = {
    playerName: state.save.nick,
    victory,
    wave: state.wave,
    power,
    gambleTries: state.stats.gambleTries,
    gambleSuccess: state.stats.gambleSuccess,
    gambleRate: rate,
    mythicCount: state.stats.mythicCount,
    mvpName: mvpUnit ? UNITS[mvpUnit.defId].name : '없음',
    mvpDmg: mvpUnit ? mvpUnit.totalDmg : 0,
  };

  document.getElementById('resultHeadline').textContent = victory
    ? `🎉 클리어! (보상 티켓 +${rewardTickets}장)`
    : `💀 패배... (보상 티켓 +${rewardTickets}장)`;

  generateReceiptCanvas(receiptStats);
  document.getElementById('resultModal').classList.remove('hidden');
  if (window.va) window.va('event', { name: 'game_end', data: { victory, wave: state.wave, power, mythics: state.stats.mythicCount } });
}

function buildSharePayload() {
  const units = state.grid.filter(Boolean).map((u) => u.defId);
  const code = encodeChallengeData({
    name: state.save.nick,
    power: calcTotalPower(),
    units,
  });
  const baseUrl = window.location.origin + window.location.pathname;
  return `${baseUrl}?boss=${code}`;
}

// ==========================================
// 이벤트 바인딩
// ==========================================
document.getElementById('startGameBtn').addEventListener('click', startNewRun);
document.getElementById('normalGachaBtn').addEventListener('click', doNormalGacha);
document.getElementById('gambleGachaBtn').addEventListener('click', doGambleGacha);
document.getElementById('mythicCraftBtn').addEventListener('click', craftReadyMythic);

document.getElementById('autoMergeBtn').addEventListener('click', () => {
  if (!state.running || state.paused) return;
  let merged = false;
  for (let i = 0; i < 16; i++) {
    const a = state.grid[i];
    if (!a || a.tier === 'MYTHIC') continue;
    for (let j = i + 1; j < 16; j++) {
      const b = state.grid[j];
      if (b && b.defId === a.defId && b.tier === a.tier) {
        tryMergeOrSwap(j, i);
        merged = true;
        break;
      }
    }
    if (merged) break;
  }
  if (!merged) showBanner('🔍 합성 가능한 동일 유닛이 없습니다.');
});

document.getElementById('sellBtn').addEventListener('click', () => {
  if (state.selectedCell >= 0 && state.grid[state.selectedCell]) {
    const u = state.grid[state.selectedCell];
    state.gold += TIER_META[u.tier].sellGold;
    state.grid[state.selectedCell] = null;
    state.selectedCell = -1;
    SFX.play('coin');
    checkMythicRecipes();
    updateHUD();
  }
});

document.getElementById('speedBtn').addEventListener('click', (e) => {
  state.speed = state.speed === 1 ? 2 : 1;
  e.target.textContent = `${state.speed}x`;
  e.target.classList.toggle('active', state.speed === 2);
});

document.getElementById('soundBtn').addEventListener('click', (e) => {
  SFX.enabled = !SFX.enabled;
  e.target.textContent = SFX.enabled ? '🔊' : '🔇';
});

document.getElementById('recipeModalBtn').addEventListener('click', () => {
  const list = document.getElementById('recipeList');
  list.innerHTML = '';
  const onBoardIds = state.grid.filter(Boolean).map((u) => u.defId);
  MYTHIC_RECIPES.forEach((rec) => {
    const ready = rec.ingredients.every((i) => onBoardIds.includes(i));
    const div = document.createElement('div');
    div.className = `recipe-item ${ready ? 'ready' : ''}`;
    const ingStr = rec.ingredients.map((id) => {
      const has = onBoardIds.includes(id);
      const u = UNITS[id];
      return `${has ? '✅' : '⬜'} ${u.emoji}${u.name}`;
    }).join(' + ');
    div.innerHTML = `<div class="rec-top">${UNITS[rec.target].emoji} ${rec.title} ${ready ? '(각성 가능!)' : ''}</div><div class="rec-ing">${ingStr}</div>`;
    list.appendChild(div);
  });
  document.getElementById('recipeModal').classList.remove('hidden');
});

document.getElementById('openMetaGachaBtn').addEventListener('click', () => {
  document.getElementById('metaPullResult').classList.add('hidden');
  document.getElementById('metaModal').classList.remove('hidden');
});

function rollWeightedRelic() {
  const totalW = META_RELICS.reduce((s, r) => s + r.weight, 0);
  let r = Math.random() * totalW;
  for (const item of META_RELICS) {
    r -= item.weight;
    if (r <= 0) return item;
  }
  return META_RELICS[0];
}

function pullMetaRelics(count) {
  if (state.save.metaTickets < count) {
    showCopyToast(`티켓이 부족합니다! (${count}장 필요)`);
    return;
  }
  state.save.metaTickets -= count;
  const results = [];
  let refund = 0;

  for (let i = 0; i < count; i++) {
    const pick = rollWeightedRelic();
    const curLv = getRelicLevel(pick.id);
    if (curLv >= pick.maxLv) {
      refund += 1; // MAX 유물 중복 시 티켓 환급
      results.push({ pick, status: 'MAX환급', lv: curLv });
    } else {
      state.save.relicLevels[pick.id] = curLv + 1;
      results.push({ pick, status: curLv === 0 ? 'NEW' : `Lv.${curLv + 1}`, lv: curLv + 1 });
    }
  }
  if (refund > 0) state.save.metaTickets += refund;
  writeSave();

  const res = document.getElementById('metaPullResult');
  res.classList.remove('hidden');
  if (count === 1) {
    const { pick, status } = results[0];
    const meta = TIER_META[pick.tier];
    res.innerHTML = `${pick.emoji} <strong style="color:${meta.color}">[${pick.tier}] ${pick.name}</strong> (${status})<br/><small>${pick.desc.replace('{v}', pick.perLv)}</small>`;
  } else {
    const itemsHtml = results.map(({ pick, status }) => {
      const meta = TIER_META[pick.tier];
      return `<div class="meta10-item" style="border-color:${meta.color}"><div>${pick.emoji}</div><div style="color:${meta.color};font-weight:900;">${status}</div></div>`;
    }).join('');
    res.innerHTML = `<div>🎉 10연차 결과! ${refund > 0 ? `(MAX 환급 +${refund}장)` : ''}</div><div class="meta10-grid">${itemsHtml}</div>`;
  }
  const hasHigh = results.some((x) => x.pick.tier === 'SSR' || x.pick.tier === 'MYTHIC');
  SFX.play(hasHigh ? 'ssr' : 'merge');
}

document.getElementById('pullMetaBtn').addEventListener('click', () => pullMetaRelics(1));
document.getElementById('pullMeta10Btn').addEventListener('click', () => pullMetaRelics(10));

// SOS 부활
document.getElementById('activateSosBtn').addEventListener('click', () => {
  state.sosUsed = true;
  state.hp = Math.max(state.hp, 5);
  state.invincibleTimer = 5;
  state.luck += 3;
  state.paused = false;
  document.getElementById('sosModal').classList.add('hidden');
  const url = buildSharePayload();
  if (navigator.clipboard) navigator.clipboard.writeText(`🚨 살려줘! 나 지금 기지 터지기 직전임: ${url}`).catch(() => {});
  showBanner('⚡ SOS 발동! 5초 무적 + 행운석 3개 지급!');
  SFX.play('ssr');
});

document.getElementById('declineSosBtn').addEventListener('click', () => {
  document.getElementById('sosModal').classList.add('hidden');
  state.paused = false;
  endGame(false);
});

// 결과 공유 & 저장
document.getElementById('shareKakaoBtn').addEventListener('click', async () => {
  if (window.va) window.va('event', { name: 'share_kakao_challenge', data: { wave: state.wave, power: calcTotalPower() } });
  const url = buildSharePayload();
  const text = `🔥 [${state.save.nick}]님이 도전장을 던졌습니다!\n전투력 ${calcTotalPower().toLocaleString()} CP — 10웨이브에서 내 덱 깰 수 있으면 와라ㅋㅋ\n👉 ${url}`;
  if (navigator.share) {
    try { await navigator.share({ title: '단톡방 용병단 도전장', text, url }); return; } catch (e) {}
  }
  if (navigator.clipboard) {
    await navigator.clipboard.writeText(text).catch(() => {});
  }
  showCopyToast('카톡 도전장 링크가 복사되었습니다!');
});

document.getElementById('downloadReceiptBtn').addEventListener('click', () => {
  const c = document.getElementById('receiptCanvas');
  const a = document.createElement('a');
  a.download = `단톡방용병단_영수증_${Date.now()}.png`;
  a.href = c.toDataURL('image/png');
  a.click();
});

document.getElementById('retryBtn').addEventListener('click', () => {
  document.getElementById('resultModal').classList.add('hidden');
  document.getElementById('lobbyModal').classList.remove('hidden');
});

document.querySelectorAll('.close-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.getElementById(btn.dataset.close).classList.add('hidden');
  });
});

// 부팅
window.addEventListener('resize', resizeCanvas);
if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
  new ResizeObserver(() => resizeCanvas()).observe(canvas.parentElement);
}
document.getElementById('mutatorName').textContent = state.mutator.name;
document.getElementById('mutatorDesc').textContent = state.mutator.desc;
loadSave();
checkChallengeParam();
resizeCanvas();
requestAnimationFrame(gameLoop);
