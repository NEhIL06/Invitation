"use client";

import { useEffect, useRef, useState } from "react";
import { Music2, Pause } from "lucide-react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { brideName, groomName } from "@/lib/invitation";

// The soundtrack starts with one silent second for the opening reveal.
const MUSIC_LEAD_IN_SECONDS = 1;

// Once the opening film has finished, drift the page down a little so guests
// see there is more below. Any touch, wheel or key press hands control back.
function scheduleAutoScroll(scrolling: Lenis) {
  const input = new AbortController();
  let moving = false;

  const delay = window.setTimeout(() => {
    if (scrolling.actualScroll !== 0 || scrolling.isScrolling || window.location.hash || document.hidden) {
      input.abort();
      return;
    }

    moving = true;
    scrolling.scrollTo(Math.round(window.innerHeight * .4), {
      duration: 1.6,
      easing: gsap.parseEase("power2.inOut"),
      onComplete: () => {
        moving = false;
        input.abort();
      },
    });
  }, 5000);

  function cancel() {
    window.clearTimeout(delay);
    input.abort();
    if (moving) {
      moving = false;
      // Stop the animation at the current position so the guest can take over.
      scrolling.stop();
      scrolling.start();
    }
  }

  for (const event of ["pointerdown", "wheel", "keydown"]) {
    window.addEventListener(event, cancel, { capture: true, passive: true, signal: input.signal });
  }
  return cancel;
}

export function InvitationExperience({ children }: { children: React.ReactNode }) {
  const [cover, setCover] = useState<"sealed" | "playing" | "open">("sealed");
  const [music, setMusic] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const musicOutput = useRef<{ context: AudioContext; gain: GainNode }>(null);
  const pauseTimer = useRef<number | undefined>(undefined);
  const page = useRef<HTMLDivElement>(null);

  useEffect(() => () => {
    window.clearTimeout(pauseTimer.current);
    void musicOutput.current?.context.close();
  }, []);

  useEffect(() => {
    if (cover === "open") return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [cover]);

  useEffect(() => {
    if (cover !== "open" || !page.current) return;
    page.current.focus({ preventScroll: true });
    gsap.registerPlugin(ScrollTrigger);
    const mm = gsap.matchMedia();
    const motionAllowed = "(prefers-reduced-motion: no-preference)";
    let autoScroll = window.matchMedia(motionAllowed).matches;
    mm.add(motionAllowed, () => {
      const scrolling = new Lenis({
        smoothWheel: true,
        syncTouch: true,
        syncTouchLerp: .085,
        lerp: .12,
        anchors: true,
        prevent: node => node.matches("dialog, .pull-seal, .book-stage"),
      });
      scrolling.on("scroll", ScrollTrigger.update);
      const tick = (seconds: number) => scrolling.raf(seconds * 1000);
      gsap.ticker.add(tick);
      const cancelAutoScroll = autoScroll ? scheduleAutoScroll(scrolling) : undefined;
      autoScroll = false;
      gsap.from(".hero-type > *", { y: 15, opacity: 0, duration: .75, stagger: .09, clearProps: "all" });
      gsap.to(".hero-scenery", { yPercent: 12, ease: "none", scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: true } });
      const frame = page.current!.querySelector<HTMLElement>(".scroll-frame")!;
      const sheet = frame.querySelector<HTMLElement>(".parchment")!;
      gsap.fromTo(frame, {
        "--rolled": () => Math.max(0, sheet.offsetHeight - frame.clientWidth * .13) + "px",
        "--roller-light": "28%",
      }, {
        "--rolled": "0px",
        "--roller-light": "70%",
        ease: "none",
        scrollTrigger: {
          trigger: frame, start: "top 92%", end: "bottom 80%",
          scrub: .18, invalidateOnRefresh: true,
        },
      });
      gsap.utils.toArray<HTMLElement>("[data-rise]").forEach(el => {
        gsap.from(el, { y: 22, opacity: 0, duration: .7, clearProps: "all", scrollTrigger: { trigger: el, start: "top 94%", once: true } });
      });
      return () => {
        cancelAutoScroll?.();
        gsap.ticker.remove(tick);
        scrolling.destroy();
      };
    }, page);
    ScrollTrigger.refresh();
    return () => mm.revert();
  }, [cover]);

  useEffect(() => {
    if (cover !== "playing") return;
    const limit = window.setTimeout(() => setCover("open"), 8500);
    return () => window.clearTimeout(limit);
  }, [cover]);

  function unseal() {
    playMusic();
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setCover("open");
      return;
    }
    setCover("playing");
    video.current?.play().catch(() => setCover("open"));
  }

  function playMusic() {
    const player = audio.current;
    if (!player) return;

    if (!musicOutput.current) {
      const context = new AudioContext();
      const gain = context.createGain();
      context.createMediaElementSource(player).connect(gain).connect(context.destination);
      musicOutput.current = { context, gain };
    }

    // Resume the audio context and start playback within the button's click.
    void musicOutput.current.context.resume().catch(() => {});
    if (pauseTimer.current !== undefined) {
      window.clearTimeout(pauseTimer.current);
      pauseTimer.current = undefined;
      fadeMusicIn();
    }
    void player.play().then(() => {
      if (!player.paused && pauseTimer.current === undefined) setMusic(true);
    }).catch(() => setMusic(false));
  }

  function fadeMusicIn() {
    const output = musicOutput.current;
    if (output && pauseTimer.current === undefined) {
      output.gain.gain.setTargetAtTime(1, output.context.currentTime, .12);
    }
  }

  function musicStopped() {
    window.clearTimeout(pauseTimer.current);
    pauseTimer.current = undefined;
    setMusic(false);
  }

  function toggleMusic() {
    const player = audio.current;
    const output = musicOutput.current;
    if (!player) return;
    if (player.paused || pauseTimer.current !== undefined) {
      if (player.ended) player.currentTime = MUSIC_LEAD_IN_SECONDS;
      playMusic();
      return;
    }
    if (!output) return;

    output.gain.gain.setTargetAtTime(0, output.context.currentTime, .12);
    setMusic(false);
    pauseTimer.current = window.setTimeout(() => {
      pauseTimer.current = undefined;
      player.pause();
    }, 750);
  }

  return <>
    {cover !== "open" && <div className="cover" role="dialog" aria-modal="true" aria-label="Wedding invitation">
      <video ref={video} className="cover-film" poster="/aarambh/cover.webp" muted playsInline preload="none"
        src="/aarambh/opening.mp4" onEnded={() => setCover("open")} onError={() => { if (cover === "playing") setCover("open"); }} />
      {cover === "sealed" && <button className="unseal" onClick={unseal} aria-label={`Open ${brideName} and ${groomName}’s wedding invitation`} autoFocus />}
    </div>}
    <div ref={page} tabIndex={-1} inert={cover !== "open"} className="invitation">
      {children}
      <audio ref={audio} src="/aarambh/alfaaz.mp3" preload="auto" onPlaying={fadeMusicIn} onPause={musicStopped} onEnded={musicStopped} onError={musicStopped} />
      <button type="button" className="music" onClick={toggleMusic} aria-pressed={music} aria-label={music ? "Pause Alfaaz" : "Play Alfaaz"}>
        {music ? <Pause size={18} /> : <Music2 size={18} />}
      </button>
    </div>
    {cover === "open" && <div className="petals" aria-hidden="true">{Array.from({ length: 10 }, (_, i) => <i key={i} style={{ left: (i * 31 % 100) + "%", animationDelay: -(i * 2.7) + "s", animationDuration: (12 + i % 5) + "s" }} />)}</div>}
  </>;
}

