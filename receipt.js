// ==========================================
// 인생 영수증(PNG) 생성기 & 카톡 도전장 URL 인코더
// ==========================================

function encodeChallengeData(payload) {
  try {
    const json = JSON.stringify(payload);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    bytes.forEach((b) => (bin += String.fromCharCode(b)));
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  } catch (e) {
    return '';
  }
}

function decodeChallengeData(str) {
  try {
    let b64 = str.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch (e) {
    return null;
  }
}

function getFunnyTitle(stats) {
  if (stats.victory && stats.mythicCount >= 2) return '운빨의 신 (단톡방 지배자)';
  if (stats.victory) return '칼퇴 성공한 능력자';
  if (stats.gambleTries >= 5 && stats.gambleSuccess === 0) return '지독한 억까 피해자';
  if (stats.gambleTries >= 8 && stats.gambleRate < 20) return '도박 중독 대참사';
  if (stats.mythicCount >= 1) return '신화 뽑고도 진 자';
  return '야근 확정 불쌍한 영혼';
}

function generateReceiptCanvas(stats) {
  const canvas = document.getElementById('receiptCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const W = 540;
  const H = 700;
  canvas.width = W;
  canvas.height = H;

  // 종이 질감 배경
  ctx.fillStyle = '#faf8f2';
  ctx.fillRect(0, 0, W, H);

  // 상단 톱니 효과
  ctx.fillStyle = '#0f172a';
  for (let x = 0; x < W; x += 24) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 12, 12);
    ctx.lineTo(x + 24, 0);
    ctx.fill();
  }

  // 헤더
  ctx.fillStyle = '#111827';
  ctx.textAlign = 'center';
  ctx.font = 'bold 28px "Pretendard", "Malgun Gothic", sans-serif';
  ctx.fillText('단톡방 용병단 영수증', W / 2, 66);

  ctx.font = '15px monospace';
  ctx.fillStyle = '#6b7280';
  const nowStr = new Date().toLocaleString('ko-KR');
  ctx.fillText(`ISSUED: ${nowStr}`, W / 2, 94);

  // 점선
  const drawDashed = (y) => {
    ctx.strokeStyle = '#9ca3af';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(36, y);
    ctx.lineTo(W - 36, y);
    ctx.stroke();
    ctx.setLineDash([]);
  };

  drawDashed(114);

  // 칭호 배지
  const title = getFunnyTitle(stats);
  ctx.fillStyle = stats.victory ? '#dc2626' : '#2563eb';
  ctx.fillRect(48, 134, W - 96, 54);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px "Pretendard", "Malgun Gothic", sans-serif';
  ctx.fillText(`칭호: ${title}`, W / 2, 168);

  // 항목 리스트
  const rows = [
    ['플레이어', stats.playerName || '무명 용병'],
    ['최종 결과', stats.victory ? `🎉 클리어 (Wave ${stats.wave})` : `💀 패배 (Wave ${stats.wave})`],
    ['최종 전투력', `${stats.power.toLocaleString()} CP`],
    ['도박 시도 / 성공', `${stats.gambleTries}회 / ${stats.gambleSuccess}회 (${stats.gambleRate}%)`],
    ['신화 소환 수', `${stats.mythicCount}마리`],
    ['MVP 유닛', stats.mvpName || '없음'],
    ['MVP 누적 딜량', `${Math.floor(stats.mvpDmg).toLocaleString()}`],
  ];

  let y = 232;
  rows.forEach(([k, v]) => {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#4b5563';
    ctx.font = '18px "Pretendard", "Malgun Gothic", sans-serif';
    ctx.fillText(k, 48, y);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#111827';
    ctx.font = 'bold 19px "Pretendard", "Malgun Gothic", sans-serif';
    ctx.fillText(v, W - 48, y);
    y += 42;
  });

  drawDashed(522);

  // 도발 문구
  ctx.textAlign = 'center';
  ctx.fillStyle = '#111827';
  ctx.font = 'bold 20px "Pretendard", "Malgun Gothic", sans-serif';
  ctx.fillText('▼ 이 기록 깨면 커피 쏜다? ▼', W / 2, 562);

  // 가짜 바코드
  ctx.fillStyle = '#111827';
  let bx = 70;
  while (bx < W - 70) {
    const bw = ((bx * 17) % 5) + 2;
    ctx.fillRect(bx, 584, bw, 56);
    bx += bw + (((bx * 7) % 4) + 2);
  }
  ctx.font = '13px monospace';
  ctx.fillStyle = '#6b7280';
  ctx.fillText(`KAKAO-LUCK-${stats.power}-W${stats.wave}`, W / 2, 662);
}
