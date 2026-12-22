import { SUBJECTS } from './data/syllabus.js';

export const MASTERY_WEIGHTS = {
  mastered: 0.9,
  normal: 0.6,
  weak: 0.35,
  unlearned: 0.1
};

export const MASTERY_CYCLE = ['unlearned', 'weak', 'normal', 'mastered'];

export const MASTERY_LABELS = {
  mastered: '熟练',
  normal: '一般',
  weak: '不熟',
  unlearned: '没学'
};

export function todayStr(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function daysBetween(fromStr, toStr) {
  const a = new Date(fromStr + 'T00:00:00');
  const b = new Date(toStr + 'T00:00:00');
  return Math.ceil((b - a) / 86400000);
}

export function getStageInfo(daysLeft) {
  if (daysLeft > 240) return { name: '基础阶段', nextMilestone: '距离强化阶段还有 ' + (daysLeft - 240) + ' 天' };
  if (daysLeft > 120) return { name: '强化阶段', nextMilestone: '距离真题冲刺还有 ' + (daysLeft - 120) + ' 天' };
  if (daysLeft > 30) return { name: '真题冲刺阶段', nextMilestone: '距离考前押题还有 ' + (daysLeft - 30) + ' 天' };
  if (daysLeft > 0) return { name: '考前最后冲刺', nextMilestone: '保持手感，稳住心态' };
  return { name: '上岸时刻', nextMilestone: '祝金榜题名！' };
}

export function getGreeting() {
  const h = new Date().getHours();
  if (h < 6) return '夜深了，注意休息哦';
  if (h < 11) return '早上好，今天状态怎么样';
  if (h < 14) return '中午好，适当午休效率更高';
  if (h < 18) return '下午好，继续稳步推进吧';
  return '晚上好，今天学得怎么样';
}

export function getWeekRange(date = new Date()) {
  const d = new Date(date);
  const day = d.getDay() || 7;
  const mon = new Date(d);
  mon.setDate(d.getDate() - day + 1);
  const sun = new Date(mon);
  sun.setDate(mon.getDate() + 6);
  return {
    start: todayStr(mon),
    end: todayStr(sun),
    label: `${String(mon.getMonth() + 1).padStart(2, '0')}.${String(mon.getDate()).padStart(2, '0')} - ${String(sun.getMonth() + 1).padStart(2, '0')}.${String(sun.getDate()).padStart(2, '0')}`
  };
}

export function getAllPoints(subject) {
  const pts = [];
  for (const mod of subject.modules) {
    for (const ch of mod.chapters) {
      for (const kp of ch.points) {
        pts.push({ ...kp, chapterTitle: ch.title, moduleTitle: mod.title, subjectId: subject.id });
      }
    }
  }
  return pts;
}

export function computeEstimates(masteryMap, targets) {
  const perSubject = {};
  let totalEst = 0;
  let totalTarget = 0;
  let totalLearned = 0;
  let totalPoints = 0;

  for (const subj of SUBJECTS) {
    const pts = getAllPoints(subj);
    const totalWeight = pts.reduce((acc, p) => acc + (p.highFreq ? 1.5 : 1), 0);
    const counts = { mastered: 0, normal: 0, weak: 0, unlearned: 0 };
    const scores = { mastered: 0, normal: 0, weak: 0, unlearned: 0 };

    for (const p of pts) {
      const st = masteryMap[p.id] || 'unlearned';
      const w = (p.highFreq ? 1.5 : 1) / totalWeight;
      const ptsValue = subj.fullScore * w * MASTERY_WEIGHTS[st];
      counts[st]++;
      scores[st] += ptsValue;
      if (st !== 'unlearned') totalLearned++;
    }

    totalPoints += pts.length;
    const est = Math.round(scores.mastered + scores.normal + scores.weak + scores.unlearned);
    const target = targets[subj.id] || subj.defaultTarget;
    totalEst += est;
    totalTarget += target;

    perSubject[subj.id] = {
      subject: subj,
      totalCount: pts.length,
      counts,
      scores: {
        mastered: Math.round(scores.mastered),
        normal: Math.round(scores.normal),
        weak: Math.round(scores.weak),
        unlearned: Math.round(scores.unlearned)
      },
      estimated: est,
      target,
      diff: est - target
    };
  }

  // Compute fastest score-boost opportunities
  const boosts = [];
  for (const subj of SUBJECTS) {
    const pts = getAllPoints(subj);
    const totalWeight = pts.reduce((acc, p) => acc + (p.highFreq ? 1.5 : 1), 0);
    const unlearnedHigh = pts.filter((p) => p.highFreq && (masteryMap[p.id] || 'unlearned') === 'unlearned');
    const unlearnedRest = pts.filter((p) => !p.highFreq && (masteryMap[p.id] || 'unlearned') === 'unlearned');
    const weakPts = pts.filter((p) => masteryMap[p.id] === 'weak');

    if (unlearnedHigh.length > 0) {
      const gain = Math.round(
        unlearnedHigh.reduce((s, p) => s + subj.fullScore * (1.5 / totalWeight) * (0.9 - 0.1), 0)
      );
      boosts.push({
        subjectId: subj.id,
        text: `${subj.name} · 学完 ${unlearnedHigh.length} 个还没学的高频考点`,
        gain
      });
    }
    if (weakPts.length > 0) {
      const gain = Math.round(
        weakPts.reduce((s, p) => s + subj.fullScore * ((p.highFreq ? 1.5 : 1) / totalWeight) * (0.9 - 0.35), 0)
      );
      boosts.push({
        subjectId: subj.id,
        text: `${subj.name} · 攻克 ${weakPts.length} 个不熟的薄弱考点`,
        gain
      });
    }
    if (unlearnedRest.length > 0) {
      const gain = Math.round(
        unlearnedRest.reduce((s, p) => s + subj.fullScore * (1 / totalWeight) * (0.9 - 0.1), 0)
      );
      boosts.push({
        subjectId: subj.id,
        text: `${subj.name} · 学完其余 ${unlearnedRest.length} 个没学的点`,
        gain
      });
    }
  }

  boosts.sort((a, b) => b.gain - a.gain);

  return {
    perSubject,
    totalEst,
    totalTarget,
    totalLearned,
    totalPoints,
    rangeLow: Math.max(0, totalEst - 25),
    rangeHigh: Math.min(500, totalEst + 35),
    boosts: boosts.slice(0, 6)
  };
}

export function compressImageFile(file, maxWidth = 1000, quality = 0.72) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function formatMinutesToHours(mins) {
  return (mins / 60).toFixed(1);
}

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function calcStreak(dates) {
  if (!Array.isArray(dates) || dates.length === 0) return 0;
  const set = new Set(dates);
  let streak = 0;
  const d = new Date();
  if (!set.has(todayStr(d))) {
    d.setDate(d.getDate() - 1);
  }
  while (set.has(todayStr(d))) {
    streak++;
    d.setDate(d.getDate() - 1);
  }
  return streak;
}

export function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
