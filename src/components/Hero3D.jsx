import { useEffect, useState } from 'react';
import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion';
import { BellRing, MessageCircle, TrendingUp } from 'lucide-react';
import { qrDataUrl } from '../lib/qr';

// A QR code on all six faces of a slowly turning cube.
export function QrCube({ size = 96, value }) {
  const [src, setSrc] = useState('');
  useEffect(() => { qrDataUrl(value, { size: 220, margin: 1, color: '#0c1f1e' }).then(setSrc); }, [value]);
  const h = size / 2;
  const faces = [`rotateY(0deg) translateZ(${h}px)`, `rotateY(90deg) translateZ(${h}px)`, `rotateY(180deg) translateZ(${h}px)`, `rotateY(-90deg) translateZ(${h}px)`, `rotateX(90deg) translateZ(${h}px)`, `rotateX(-90deg) translateZ(${h}px)`];
  return (
    <div style={{ width: size, height: size, perspective: 600 }} aria-hidden="true">
      <div className="animate-spin3d relative h-full w-full" style={{ transformStyle: 'preserve-3d' }}>
        {faces.map((t, i) => (
          <div key={i} className="absolute inset-0 rounded-xl border border-white/70 bg-white p-2 shadow-[inset_0_0_14px_rgba(0,0,0,.12)]" style={{ transform: t, backfaceVisibility: 'hidden' }}>
            {src && <img src={src} alt="" className="h-full w-full" />}
          </div>
        ))}
      </div>
    </div>
  );
}

function Phone() {
  const items = [{ e: '🍔', n: 'Zinger Stack', p: 690 }, { e: '🍟', n: 'Masala Fries', p: 320 }, { e: '🥤', n: 'Mint Margarita', p: 280 }];
  return (
    <div className="w-[270px] rounded-[2.6rem] border-[7px] border-[#2a3b3a] bg-[#fbf8f3] p-3 shadow-[0_40px_80px_-20px_rgba(0,0,0,.7),inset_0_0_0_1px_rgba(255,255,255,.2)] sm:w-[290px]">
      <div className="mx-auto mb-3 h-1.5 w-16 rounded-full bg-slate-300" />
      <div className="rounded-2xl bg-ink p-4 text-white">
        <p className="font-display text-lg font-extrabold">Dera Cafe</p>
        <p className="text-xs text-white/60">Open until 11:30 PM</p>
        <div className="mt-3 flex gap-1.5 text-[11px] font-semibold">
          <span className="rounded-full bg-brand px-2.5 py-1">Burgers</span><span className="rounded-full bg-white/10 px-2.5 py-1">Sides</span><span className="rounded-full bg-white/10 px-2.5 py-1">Drinks</span>
        </div>
      </div>
      <div className="mt-3 space-y-2.5">
        {items.map((i) => (
          <div key={i.n} className="flex items-center gap-3 rounded-xl bg-white p-2.5 shadow-sm">
            <span className="grid h-12 w-12 place-items-center rounded-lg bg-brand/10 text-2xl">{i.e}</span>
            <div className="min-w-0 flex-1"><p className="truncate text-[13px] font-bold text-ink">{i.n}</p><p className="text-xs text-slate-500">Rs. {i.p}</p></div>
            <span className="grid h-7 w-7 place-items-center rounded-full bg-brand text-lg font-bold leading-none text-white">+</span>
          </div>
        ))}
      </div>
      <div className="mt-3 rounded-xl bg-brand px-3.5 py-3 text-center text-[13px] font-bold text-white shadow-[0_4px_0_0_rgba(0,0,0,.22)]">Place order · Rs. 1,010</div>
    </div>
  );
}

// Mouse-aware 3D scene: layers sit at different depths so they slide against each other.
export default function Hero3D() {
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const rotX = useSpring(useTransform(my, [-1, 1], [9, -9]), { stiffness: 110, damping: 16 });
  const rotY = useSpring(useTransform(mx, [-1, 1], [-14, 14]), { stiffness: 110, damping: 16 });
  const url = typeof window !== 'undefined' ? `${window.location.origin}/dera-cafe` : 'https://example.com';

  const onMove = (e) => {
    if (!window.matchMedia?.('(hover: hover)').matches) return;
    const r = e.currentTarget.getBoundingClientRect();
    mx.set(((e.clientX - r.left) / r.width) * 2 - 1);
    my.set(((e.clientY - r.top) / r.height) * 2 - 1);
  };
  const reset = () => { mx.set(0); my.set(0); };
  const z = (px) => ({ transform: `translateZ(${px}px)` });

  return (
    <div onMouseMove={onMove} onMouseLeave={reset} className="relative mx-auto flex h-[560px] w-full max-w-[520px] items-center justify-center" style={{ perspective: 1400 }}>
      <div className="pointer-events-none absolute bottom-6 h-10 w-64 rounded-[50%] bg-black/40 blur-2xl" aria-hidden="true" />
      <motion.div style={{ rotateX: rotX, rotateY: rotY, transformStyle: 'preserve-3d' }} className="relative">
        <div style={z(0)}><div className="animate-floaty"><Phone /></div></div>

        <div className="absolute -left-20 top-6 hidden sm:block" style={z(110)}>
          <div className="animate-floaty" style={{ animationDelay: '-1.5s' }}><QrCube value={url} size={96} /></div>
        </div>

        <div className="absolute -right-24 top-10 w-52 rounded-2xl bg-white p-3.5 shadow-[0_24px_40px_-12px_rgba(0,0,0,.55)]" style={z(95)}>
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-sky-500 text-white"><BellRing size={17} /></span>
            <div className="min-w-0"><p className="text-[11px] font-semibold text-slate-500">New order</p><p className="text-sm font-extrabold text-ink">#K7Q2 · Table 4</p></div>
          </div>
          <p className="mt-2 text-xs text-slate-500">2 items · Rs. 1,380</p>
          <div className="mt-2 flex gap-1.5"><span className="flex-1 rounded-lg bg-brand py-1 text-center text-[11px] font-bold text-white">Accept</span><span className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-600">Reject</span></div>
        </div>

        <div className="absolute -bottom-2 -left-24 hidden w-48 rounded-2xl bg-white p-3.5 shadow-[0_24px_40px_-12px_rgba(0,0,0,.55)] sm:block" style={z(65)}>
          <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500"><TrendingUp size={13} className="text-emerald-600" /> Sales today</p>
          <p className="font-display text-xl font-extrabold text-ink">Rs. 48,200</p>
          <div className="mt-1.5 flex h-8 items-end gap-1">{[35, 55, 40, 70, 60, 90, 75].map((h, i) => <span key={i} className="flex-1 rounded-t bg-brand" style={{ height: `${h}%`, opacity: 0.4 + i * 0.09 }} />)}</div>
        </div>

        <div className="absolute -right-16 bottom-16 flex items-center gap-2 rounded-full bg-[#25d366] px-3.5 py-2 text-xs font-bold text-white shadow-[0_18px_30px_-10px_rgba(0,0,0,.5)]" style={z(130)}>
          <MessageCircle size={15} /> WhatsApp copy sent
        </div>
      </motion.div>
    </div>
  );
}
