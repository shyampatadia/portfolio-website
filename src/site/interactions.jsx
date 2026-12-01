import { Fragment, forwardRef, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import * as Tabs from "@radix-ui/react-tabs";
import { AnimatePresence, cancelFrame, frame, motion, transform, useInView, useIsPresent, useMotionTemplate, useMotionValue, useReducedMotion, useSpring, useTransform } from "motion/react";
import { ReactLenis, useLenis } from "lenis/react";
import "lenis/dist/lenis.css";
import { Plus, X } from "lucide-react";

export { useLenis };

// Smooth scroll for the whole page (Lenis). It runs inside Motion's frame loop, in the
// "setup" step, so Lenis writes the scroll position before Motion measures it and every
// scroll-linked animation sees the same frame. Lenis honours prefers-reduced-motion itself;
// on touch screens scrolling stays native.
export function SmoothScroll({ children }) {
  const ref = useRef(null);
  useEffect(() => {
    const step = ({ timestamp }) => ref.current?.lenis?.raf(timestamp);
    frame.setup(step, true);
    return () => cancelFrame(step);
  }, []);
  return <ReactLenis root ref={ref} options={{ autoRaf: false, lerp: .085, wheelMultiplier: .9 }}>{children}</ReactLenis>;
}


// Motion tokens. Same values as the --dur-* / --ease-* CSS variables and the
// "Contour motion" variables in the Figma file (seconds there and here).
export const EASE = [.16, 1, .3, 1];      // --ease-out: entrances
export const EASE_MOVE = [.2, 0, 0, 1];   // --ease-move: shared-element morphs
export const EASE_IN = [.4, 0, 1, 1];     // --ease-in: exits
export const DUR = { instant: .12, fast: .2, base: .35, slow: .55, stagger: .06 };

// `arrival="morph"`: a work card is opening into this page, so the page itself
// stays put and its parts arrive on their own (see Collection). When leaving
// after a morph, AnimatePresence passes { morph, shift } as `custom`: the page
// is held where the reader last saw it (the window has already jumped to the
// top) and fades out fast.
export const PageTransition = forwardRef(function PageTransition({ children, onReady, arrival }, ref) {
  const present = useIsPresent();
  const reduce = useReducedMotion();
  const morph = arrival === "morph";
  useEffect(() => {
    if (!morph) return undefined;
    const timer = setTimeout(() => onReady?.(), (DUR.slow + .1) * 1000);
    return () => clearTimeout(timer);
  }, []);
  const variants = {
    enter: morph ? { opacity: 1, y: 0 } : { opacity: 0, y: reduce ? 0 : 20 },
    show: { opacity: 1, y: 0, transition: { duration: reduce ? .1 : .38, ease: EASE } },
    exit: (info) => info?.morph
      ? { opacity: 0, y: [-info.shift, -info.shift - 12], pointerEvents: "none", transition: { duration: DUR.fast, ease: EASE_IN } }
      : { opacity: 0, y: reduce ? 0 : -12, pointerEvents: "none", transition: { duration: reduce ? .1 : .38, ease: EASE } },
  };
  return <motion.section ref={ref} className="page-transition" style={morph ? { position: "relative", zIndex: 1 } : undefined} aria-hidden={!present || undefined} inert={present ? undefined : ""} variants={variants} initial="enter" animate="show" exit="exit" onAnimationComplete={(name) => { if (present && name === "show" && !morph) onReady?.(); }}>{children}</motion.section>;
});

export function Disclosure({ title, children, className = "" }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return <section className={`disclosure ${open ? "is-open" : ""} ${className}`}>
    <button id={`${id}-label`} className="disclosure-trigger" aria-expanded={open} aria-controls={`${id}-content`} onClick={() => setOpen(!open)}><span>{title}</span><Plus size={18} aria-hidden="true" /></button>
    <div className="disclosure-grid" data-open={open} aria-hidden={!open} inert={open ? undefined : ""}>
      <div className="disclosure-clip"><div id={`${id}-content`} className="disclosure-content" role="region" aria-labelledby={`${id}-label`}>{children}</div></div>
    </div>
  </section>;
}

// Sections sit in groups (Home, Work, Background, Notes). One highlight slides between
// them, across groups, as a shared layout element.
export function FloatingNavigation({ groups, icons, active }) {
  const reduce = useReducedMotion();
  return <nav className="floating-navigation" aria-label="Portfolio sections">
    <Tabs.List aria-label="Explore Shyam’s portfolio">{groups.map((group) => <div className="nav-group" key={group.label} title={group.label}>
      {group.items.map((section) => {
        const Icon = icons[section];
        return <Tabs.Trigger key={section} value={section.toLowerCase()}>
          {active === section.toLowerCase() && <motion.span className="dock-selection" layoutId="section-selection" transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 520, damping: 42 }} />}
          <Icon size={18} aria-hidden="true" /><span>{section}</span>
        </Tabs.Trigger>;
      })}
    </div>)}</Tabs.List>
  </nav>;
}

// Sliding number: each digit rolls up from 0 like an odometer, once, when it scrolls into view.
// Values with more than one number in them ("v2.0.0", "4.00 / 4.00") are shown as they are.
export function SlidingNumber({ value }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: "0px 0px -10% 0px" });
  const match = /^([^\d]*)(\d[\d,]*(?:\.\d+)?)([^\d]*)$/.exec(String(value));
  if (!match) return value;
  const [, before, number, after] = match;
  return <span ref={ref} className="sliding-number">
    <span className="sr-only">{value}</span>
    <span aria-hidden="true">{before}{[...number].map((char, i) => /\d/.test(char)
      ? <span key={i} className="digit"><motion.span className="digit-strip" initial={{ y: "0%" }} animate={{ y: inView ? `${-Number(char) * 10}%` : "0%" }} transition={{ type: "spring", stiffness: 120, damping: 20, delay: i * .06 }}>{"0123456789".split("").map((d) => <span key={d}>{d}</span>)}</motion.span></span>
      : <span key={i}>{char}</span>)}{after}</span>
  </span>;
}

// Morphing dialog: the thing you click (a book cover, a figure) grows into the dialog and
// shrinks back into place on close. The trigger and the dialog share `layoutId`. Closes on
// Escape, the backdrop, or the close button; focus goes to the close button and comes back.
export function MorphDialog({ layoutId, open, onClose, label, className = "", children }) {
  const closeRef = useRef(null);
  const lenis = useLenis();
  useEffect(() => {
    if (!open) return undefined;
    const returnTo = document.activeElement;
    closeRef.current?.focus({ preventScroll: true });
    lenis?.stop(); // the page behind holds still while the dialog is open
    const onKey = (event) => { if (event.key === "Escape") onClose(); };
    addEventListener("keydown", onKey);
    return () => { removeEventListener("keydown", onKey); lenis?.start(); returnTo?.focus?.({ preventScroll: true }); };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  return createPortal(<AnimatePresence>{open && <motion.div className="morph-layer" key={layoutId} exit={{ opacity: 1 }}>
    <motion.div className="morph-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: DUR.fast }} onClick={onClose} />
    <motion.div role="dialog" aria-modal="true" aria-label={label} layoutId={layoutId} className={`morph-dialog ${className}`} data-lenis-prevent style={{ borderRadius: 14 }} transition={{ type: "spring", bounce: .1, duration: .5 }}>
      <button ref={closeRef} type="button" className="morph-close" onClick={onClose} aria-label="Close"><X size={18} aria-hidden="true" /></button>
      {children}
    </motion.div>
  </motion.div>}</AnimatePresence>, document.body);
}

// Reveal: a list whose items fade up one after another the first time the list scrolls into
// view. Put `revealItem` on each child (they must be motion elements).
const revealList = { hidden: {}, shown: { transition: { staggerChildren: DUR.stagger * 1.2, delayChildren: .05 } } };
export const revealItem = { variants: { hidden: { opacity: 0, y: 14 }, shown: { opacity: 1, y: 0, transition: { duration: DUR.base, ease: EASE } } } };
export function Reveal({ as = "div", children, ...props }) {
  const Tag = motion[as];
  return <Tag variants={revealList} initial="hidden" whileInView="shown" viewport={{ once: true, margin: "0px 0px -8% 0px" }} {...props}>{children}</Tag>;
}

// Gliding highlight: one soft background that slides to whichever item you hover, and fades
// out when you leave the list. `group` must be unique on the page (it names the layoutId).
export function useGlide(group) {
  const [hovered, setHovered] = useState(null);
  return {
    listProps: { onMouseLeave: () => setHovered(null) },
    itemProps: (key) => ({ onMouseEnter: () => setHovered(key), onFocus: () => setHovered(key) }),
    highlight: (key) => <AnimatePresence initial={false}>{hovered === key && <motion.span className="glide" layoutId={`glide-${group}`} aria-hidden="true" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ type: "spring", stiffness: 520, damping: 42, opacity: { duration: .15 } }} />}</AnimatePresence>,
  };
}

// Headings rise into place word by word from behind an invisible edge. Plays once when the
// heading mounts (or, with `inView`, when it first scrolls into view). `renderWord` can swap a
// word for something richer (the hero's name); the heading keeps `text` as its label.
const wordList = { hidden: {}, shown: (delay = 0) => ({ transition: { staggerChildren: .045, delayChildren: delay } }) };
const wordRise = { hidden: { y: "108%" }, shown: { y: "0%", transition: { duration: .8, ease: EASE } } };
export function WordReveal({ as = "h1", text, delay = 0, inView = false, renderWord, ...props }) {
  const Tag = motion[as];
  const trigger = inView ? { whileInView: "shown", viewport: { once: true, margin: "0px 0px -10% 0px" } } : { animate: "shown" };
  const words = String(text).split(" ");
  return <Tag aria-label={text} variants={wordList} custom={delay} initial="hidden" {...trigger} {...props}>
    {words.map((word, i) => <Fragment key={i}><span className="word-mask" aria-hidden="true"><motion.span className="word" variants={wordRise}>{renderWord ? renderWord(word, i) : word}</motion.span></span>{i < words.length - 1 ? " " : null}</Fragment>)}
  </Tag>;
}

// Scroll-linked styles, always computed in JS. An array-form useTransform on a useScroll value
// is handed to the browser's ScrollTimeline, and with a `target` + offsets that mapping comes
// out wrong here (opacity drifted back up after it should have reached 0). A function
// transform is never handed off. Ranges are fixed for the component's life.
export function useScrollMap(value, input, output) {
  const map = useMemo(() => transform(input, output), []); // eslint-disable-line react-hooks/exhaustive-deps
  return useTransform(value, (v) => map(v));
}

// Tilt card: the card leans gently toward the cursor (a few degrees, on a spring) and a soft
// light follows the pointer across it. Stays still for touch and reduced-motion readers.
export function TiltCard({ as = "li", className = "", children, ...props }) {
  const Tag = motion[as];
  const ref = useRef(null);
  const reduce = useReducedMotion();
  const rx = useMotionValue(0), ry = useMotionValue(0);
  const gx = useMotionValue(50), gy = useMotionValue(50);
  const rotateX = useSpring(rx, { stiffness: 220, damping: 22 });
  const rotateY = useSpring(ry, { stiffness: 220, damping: 22 });
  const light = useMotionTemplate`radial-gradient(380px circle at ${gx}% ${gy}%, oklch(100% 0 0 / .55), transparent 62%)`;
  const move = (event) => {
    if (reduce || event.pointerType === "touch") return;
    const box = ref.current.getBoundingClientRect();
    const px = (event.clientX - box.left) / box.width, py = (event.clientY - box.top) / box.height;
    ry.set((px - .5) * 9); rx.set((.5 - py) * 7); gx.set(px * 100); gy.set(py * 100);
  };
  const leave = () => { rx.set(0); ry.set(0); };
  return <Tag ref={ref} className={`tilt-card ${className}`} onPointerMove={move} onPointerLeave={leave} style={{ rotateX, rotateY, transformPerspective: 900 }} {...props}>
    <motion.span className="tilt-light" style={{ background: light }} aria-hidden="true" />
    {children}
  </Tag>;
}
