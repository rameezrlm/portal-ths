import React, { useEffect, useRef, useState } from 'react';
import { Gamepad2, Heart, LockKeyhole, RotateCcw, Sparkles, Star, Brain, Rabbit } from 'lucide-react';

type Props = { courseName: string; message: string };
type Game = 'runner' | 'memory' | 'stars';

const games: { id: Game; name: string; description: string; icon: React.ReactNode }[] = [
  { id: 'runner', name: 'Dino Dash', description: 'Jump over cacti in a Chrome-style runner', icon: <Rabbit className="h-4 w-4" /> },
  { id: 'memory', name: 'Memory Match', description: 'Flip cards and find all the pairs', icon: <Brain className="h-4 w-4" /> },
  { id: 'stars', name: 'Star Catcher', description: 'Tap the glowing star to score points', icon: <Star className="h-4 w-4" /> },
];

function DinoDash() {
  const [running, setRunning] = useState(false);
  const [over, setOver] = useState(false);
  const [score, setScore] = useState(0);
  const [obstacle, setObstacle] = useState(100);
  const [jumping, setJumping] = useState(false);
  const jumpUntil = useRef(0);
  const state = useRef({ running: false, jumping: false, obstacle: 100, score: 0 });
  const restart = () => {
    state.current = { running: true, jumping: false, obstacle: 100, score: 0 };
    jumpUntil.current = 0;
    setRunning(true); setOver(false); setScore(0); setObstacle(100); setJumping(false);
  };
  const jump = () => {
    if (!state.current.running) { if (over || !running) restart(); return; }
    state.current.jumping = true;
    jumpUntil.current = Date.now() + 650;
    setJumping(true);
  };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.code === 'Space' || event.code === 'ArrowUp') { event.preventDefault(); jump(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      const next = state.current.obstacle - 2.4;
      const scoreNow = state.current.score + 1;
      if (Date.now() >= jumpUntil.current) { state.current.jumping = false; setJumping(false); }
      if (next < 13 && next > 5 && !state.current.jumping) {
        state.current.running = false;
        setRunning(false); setOver(true);
        return;
      }
      if (next <= 0) state.current.obstacle = 100 + Math.random() * 30;
      else state.current.obstacle = next;
      state.current.score = scoreNow;
      setObstacle(state.current.obstacle);
      setScore(Math.floor(scoreNow / 3));
    }, 45);
    return () => window.clearInterval(timer);
  }, [running]);
  return <div className="rounded-2xl border border-white/10 bg-slate-950/70 p-4">
    <div className="flex items-center justify-between"><div><p className="text-sm font-extrabold text-white">Dino Dash</p><p className="text-[11px] text-slate-400">Press Space, ↑, or tap Jump</p></div><div className="rounded-lg bg-white/5 px-3 py-1.5 text-right"><span className="block text-[9px] font-bold uppercase tracking-widest text-slate-400">Score</span><span className="font-black text-amber-300">{score}</span></div></div>
    <div className="relative mt-4 h-36 overflow-hidden rounded-xl border border-white/5 bg-gradient-to-b from-sky-950 to-slate-900" role="img" aria-label={`Dino Dash game, score ${score}${over ? ', game over' : ''}`}>
      <div className="absolute left-0 right-0 top-5 flex justify-around text-sm opacity-60"><span>☁️</span><span>☁️</span><span>☁️</span></div>
      <div className="absolute bottom-7 left-0 right-0 h-px bg-emerald-300/50" />
      <span className={`absolute bottom-8 left-[14%] text-4xl transition-transform duration-150 ${jumping ? '-translate-y-12' : ''}`} aria-hidden="true">🦖</span>
      <span className="absolute bottom-8 text-3xl" style={{ left: `${obstacle}%` }} aria-hidden="true">🌵</span>
      <div className="absolute bottom-0 h-7 w-full opacity-30" style={{ backgroundImage: 'radial-gradient(circle, #a7f3d0 1px, transparent 1px)', backgroundSize: '20px 12px' }} />
      {!running && <div className="absolute inset-0 grid place-items-center bg-slate-950/55"><button type="button" onClick={restart} className="rounded-xl bg-emerald-400 px-5 py-2 text-sm font-extrabold text-slate-950 shadow-lg shadow-emerald-950/40">{over ? 'Play again' : 'Start running'}</button></div>}
    </div>
    <div className="mt-3 flex items-center justify-between"><span className="text-[11px] text-slate-400">Jump over the cactus!</span><button type="button" onClick={jump} className="rounded-lg bg-amber-300 px-4 py-2 text-xs font-extrabold text-slate-950 active:scale-95">JUMP ↑</button></div>
  </div>;
}

function MemoryMatch() {
  const [cards, setCards] = useState(() => shuffleCards());
  const [open, setOpen] = useState<number[]>([]);
  const [matched, setMatched] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const reset = () => { setCards(shuffleCards()); setOpen([]); setMatched([]); setMoves(0); };
  const flip = (index: number) => {
    if (open.length === 2 || open.includes(index) || matched.includes(index)) return;
    const next = [...open, index]; setOpen(next);
    if (next.length === 2) {
      setMoves(value => value + 1);
      if (cards[next[0]] === cards[next[1]]) { setMatched(value => [...value, ...next]); setOpen([]); }
      else window.setTimeout(() => setOpen([]), 700);
    }
  };
  return <div className="rounded-2xl border border-white/10 bg-slate-950/70 p-4"><div className="mb-3 flex items-center justify-between"><div><p className="text-sm font-extrabold text-white">Memory Match</p><p className="text-[11px] text-slate-400">Moves: {moves} · Pairs: {matched.length / 2}/6</p></div><button type="button" onClick={reset} aria-label="Restart memory game" className="rounded-lg p-2 text-cyan-200 hover:bg-white/10"><RotateCcw className="h-4 w-4" /></button></div><div className="grid grid-cols-4 gap-2" role="group" aria-label="Memory match cards">{cards.map((card, index) => <button type="button" key={index} onClick={() => flip(index)} aria-label={open.includes(index) || matched.includes(index) ? `Card ${card}` : `Reveal card ${index + 1}`} className={`grid aspect-square place-items-center rounded-xl border text-2xl transition ${open.includes(index) || matched.includes(index) ? 'border-cyan-300/50 bg-cyan-300/15' : 'border-white/10 bg-white/5 hover:bg-white/10'}`}>{open.includes(index) || matched.includes(index) ? card : '❔'}</button>)}</div>{matched.length === 12 && <p className="mt-3 text-center text-xs font-bold text-emerald-300" role="status">You found every pair in {moves} moves! 🎉</p>}</div>;
}
function shuffleCards() { return ['🌟', '🌈', '🚀', '🐼', '🍉', '⚽', '🌟', '🌈', '🚀', '🐼', '🍉', '⚽'].sort(() => Math.random() - 0.5); }

function StarCatcher() {
  const [target, setTarget] = useState(() => Math.floor(Math.random() * 9));
  const [score, setScore] = useState(0);
  const reset = () => { setScore(0); setTarget(Math.floor(Math.random() * 9)); };
  return <div className="rounded-2xl border border-white/10 bg-slate-950/70 p-4"><div className="mb-3 flex items-center justify-between"><div><p className="text-sm font-extrabold text-white">Star Catcher</p><p className="text-[11px] text-slate-400">Tap the glowing star to collect points</p></div><div className="rounded-lg bg-amber-300/10 px-3 py-1.5 text-sm font-black text-amber-300">Score {score}</div></div><div className="grid grid-cols-3 gap-2" role="group" aria-label="Star catcher game board">{Array.from({ length: 9 }, (_, index) => <button key={index} type="button" aria-label={index === target ? 'Catch the star' : `Empty spot ${index + 1}`} onClick={() => { if (index === target) { setScore(value => value + 1); setTarget(Math.floor(Math.random() * 9)); } }} className={`grid aspect-square place-items-center rounded-xl border transition active:scale-90 ${index === target ? 'border-amber-200/60 bg-gradient-to-br from-amber-300/30 to-fuchsia-400/20 shadow-lg shadow-amber-300/20 hover:scale-105' : 'border-white/5 bg-white/[.035]'}`}>{index === target ? <Star className="h-8 w-8 fill-amber-300 text-amber-200" /> : <span className="text-lg text-slate-700">·</span>}</button>)}</div><div className="mt-3 flex items-center justify-between text-xs text-slate-400"><span>{score >= 5 ? 'Amazing catching! ✨' : 'Catch as many as you can'}</span><button type="button" onClick={reset} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-semibold text-cyan-200 hover:bg-white/10"><RotateCcw className="h-3.5 w-3.5" />Reset</button></div></div>;
}

export const StudentPortalLock: React.FC<Props> = ({ courseName, message }) => {
  const [game, setGame] = useState<Game>('runner');
  const activeGame = games.find(item => item.id === game)!;
  return <div className="relative isolate mx-auto flex min-h-[65vh] max-w-5xl items-center justify-center overflow-hidden rounded-[2rem] bg-slate-950 px-4 py-10 text-white sm:px-8">
    <div className="pointer-events-none absolute -left-16 -top-20 h-64 w-64 rounded-full bg-fuchsia-500/25 blur-3xl" /><div className="pointer-events-none absolute -bottom-28 -right-10 h-80 w-80 rounded-full bg-cyan-400/20 blur-3xl" />
    <div className="relative grid w-full gap-8 lg:grid-cols-[.9fr_1.1fr] lg:items-center">
      <section className="text-center lg:text-left"><div className="mx-auto mb-5 grid h-16 w-16 place-items-center rounded-2xl border border-white/10 bg-white/10 text-amber-300 shadow-lg shadow-fuchsia-950/30 lg:mx-0"><LockKeyhole className="h-8 w-8" /></div><p className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[11px] font-bold uppercase tracking-[.18em] text-cyan-200"><Sparkles className="h-3.5 w-3.5" />Quick class break</p><h1 className="mt-4 text-3xl font-black tracking-tight sm:text-4xl">We’ll be back soon!</h1><p className="mt-3 text-sm leading-relaxed text-slate-300">Your teacher has temporarily paused <strong className="text-white">{courseName}</strong>.</p><div className="mt-5 rounded-2xl border border-white/10 bg-white/[.07] p-4 text-sm leading-relaxed text-slate-200">{message || 'The classroom is taking a short pause. Hang tight, and we’ll be ready for you soon!'}</div><p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-slate-400 lg:justify-start"><Heart className="h-3.5 w-3.5 fill-pink-400 text-pink-400" />Your progress is safe. Check back in a little while.</p></section>
      <section className="rounded-3xl border border-white/10 bg-slate-900/75 p-4 shadow-2xl shadow-black/30 backdrop-blur sm:p-5" aria-label="Choose a mini game"><div className="mb-4 flex items-center gap-2"><Gamepad2 className="h-5 w-5 text-cyan-300" /><div><h2 className="text-lg font-extrabold">Pick a mini game</h2><p className="text-[11px] text-slate-400">Your break, your choice!</p></div></div><div className="mb-4 grid grid-cols-3 gap-2" role="tablist" aria-label="Mini games">{games.map(item => <button key={item.id} type="button" role="tab" aria-selected={game === item.id} onClick={() => setGame(item.id)} className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2 text-center text-[10px] font-bold transition sm:text-[11px] ${game === item.id ? 'border-cyan-300/50 bg-cyan-300/15 text-cyan-100' : 'border-white/10 bg-white/[.03] text-slate-400 hover:bg-white/[.08]'}`}>{item.icon}{item.name}</button>)}</div><p className="mb-3 text-center text-[11px] text-slate-400">{activeGame.description}</p><div role="tabpanel">{game === 'runner' ? <DinoDash /> : game === 'memory' ? <MemoryMatch /> : <StarCatcher />}</div></section>
    </div>
  </div>;
};
