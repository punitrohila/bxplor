"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import Lenis from "lenis";
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  Gift,
  Globe,
  Layers,
  Megaphone,
  Menu,
  PhoneCall,
  Sparkles,
  Target,
  X,
} from "lucide-react";
import { BxplorLogo } from "./BxplorLogo";
import { HeroCanvasWrapper } from "./HeroCanvasWrapper";
import bxplorLogoImg from "../../public/bxplor-logo.jpg";

gsap.registerPlugin(useGSAP, ScrollTrigger);

const SERVICES = [
  {
    icon: Globe,
    title: "Project Website & 3D Layout",
    description:
      "Dedicated high-converting project websites paired with clean 3D layouts so buyers visualize the property before visiting.",
  },
  {
    icon: Layers,
    title: "Real Estate Branding",
    description:
      "Complete visual identity, positioning, and creative direction tailored to elevate your residential or commercial project.",
  },
  {
    icon: Camera,
    title: "Drone & Influencer Video Shoots",
    description:
      "4 monthly promotional videos, aerial drone cinematography, crisp editing, and our on-camera influencer presenting your site.",
  },
  {
    icon: Megaphone,
    title: "Social Media Management",
    description:
      "Consistent Instagram Reels, property walkthroughs, and polished brand presence built for local and NRI buyers.",
  },
  {
    icon: Target,
    title: "Meta Ads & Lead Generation",
    description:
      "Performance-focused Facebook and Instagram ad campaigns engineered to bring high-intent real estate inquiries.",
  },
  {
    icon: PhoneCall,
    title: "Sales Management & Calling",
    description:
      "Dedicated lead qualification, follow-up calling, and sales pipeline management to convert inquiries into booked site visits.",
  },
];

const COMPARISON_ROWS = [
  {
    oldWay: "Static project photos buyers scroll past in 0.2 seconds",
    bxplorWay: "4 Cinematic Drone + On-Camera Influencer Reels every month",
  },
  {
    oldWay: "Paying ₹40,000+ extra to a separate agency for a project website",
    bxplorWay: "FREE Custom Project Website included with our ₹90K Accelerator",
  },
  {
    oldWay: "Vanity likes & cold portal leads with zero calling follow-up",
    bxplorWay: "Hyper-targeted Meta Ads + dedicated Sales Calling for site visits",
  },
  {
    oldWay: "Opaque ad margins where you never know actual spend",
    bxplorWay: "100% transparent ₹30,000 client ad spend + weekly ROI reports",
  },
];

const LAUNCH_ROADMAP = [
  {
    week: "Week 01",
    title: "Brand, 3D Layout & Free Website",
    detail:
      "Project positioning, 3D visual layout design, and your dedicated lead-capture website built mobile-first.",
  },
  {
    week: "Week 02",
    title: "Drone & Influencer Site Shoot",
    detail:
      "On-location aerial drone capture, on-camera influencer walkthroughs, and 4 high-retention promotional edits.",
  },
  {
    week: "Week 03",
    title: "Meta Ads & Instagram Rollout",
    detail:
      "Targeted Facebook & Instagram buyer campaigns go live with instant lead forms and WhatsApp routing.",
  },
  {
    week: "Week 04",
    title: "Sales Calling & Site Visits",
    detail:
      "Every incoming buyer inquiry is called, qualified, and scheduled for project visits with weekly reporting.",
  },
];

interface PackageTier {
  id: string;
  name: string;
  badge?: string;
  price: string;
  cadence: string;
  subtitle: string;
  highlighted?: boolean;
  freeWebsiteBonus?: boolean;
  breakdown?: { label: string; amount: string }[];
  features: string[];
}

const PACKAGES: PackageTier[] = [
  {
    id: "growth-combo",
    name: "Growth & Content Combo",
    price: "₹60,000",
    cadence: "/ month",
    subtitle:
      "Agency management + monthly drone & influencer content production (client runs ad spend separately).",
    breakdown: [
      { label: "Digital, Social, Ads & Sales Management", amount: "₹45,000" },
      { label: "4 Videos, Drone, Influencer & Editing", amount: "₹15,000" },
    ],
    features: [
      "Full Social Media & Meta Ads Management",
      "Targeted Real Estate Lead Generation",
      "Dedicated Sales Management & Calling Follow-up",
      "4 Promotional Videos every month",
      "Aerial Drone Shoot & Professional Editing",
      "On-Camera Influencer / Presenter Included",
    ],
  },
  {
    id: "accelerator",
    name: "Complete Project Accelerator",
    badge: "Most Recommended · Free Website",
    price: "₹90,000",
    cadence: "/ month",
    subtitle:
      "The high-value sweet spot — branding, 3D layout, FREE custom website, film production, sales management, and ad spend.",
    highlighted: true,
    freeWebsiteBonus: true,
    breakdown: [
      { label: "Digital, Social, Ads & Sales Management", amount: "₹45,000" },
      { label: "4 Videos, Drone, Influencer & Editing", amount: "₹15,000" },
      { label: "Client Meta Ad Spend Budget", amount: "₹30,000" },
    ],
    features: [
      "FREE Custom Real Estate Project Website (Worth ₹40,000+)",
      "3D Property Layout Design & Complete Project Branding",
      "Full Social Media Management (Instagram Reels, Posts & Stories)",
      "Meta Ads Management & Performance Optimization",
      "Dedicated Sales Management, Lead Calling & Site-Visit Follow-ups",
      "4 Monthly Promo Videos + Aerial Drone Shoot + Pro Editing",
      "On-Camera Influencer / Presenter Featured in Project Videos",
      "₹30,000 Direct Meta Ad Spend Transparently Managed",
      "Weekly Lead Pipeline, Calling & ROI Performance Reports",
    ],
  },
  {
    id: "signature-dominance",
    name: "Signature Dominance Suite",
    badge: "Enterprise Launch",
    price: "₹1,45,000",
    cadence: "/ month",
    subtitle:
      "Built for flagship townships & luxury launches — full 3D walkthroughs, multi-channel ads, investor outreach, and sales closing.",
    breakdown: [
      { label: "Omnichannel Ads, Social & Sales Desk", amount: "₹65,000" },
      { label: "8 Reels, FPV Drone, 3D Walkthrough & Influencers", amount: "₹30,000" },
      { label: "Client Meta + Google Ad Spend Budget", amount: "₹50,000" },
    ],
    features: [
      "Everything in Complete Project Accelerator + FREE Multi-Page 3D Website",
      "Personalized 3D Architectural Walkthrough & Interactive Floorplans",
      "8 Monthly Promo Reels + FPV Drone + Dual Influencer Shoots",
      "Meta, Google Search & YouTube High-Intent Ad Campaigns",
      "Dedicated Sales Closing Support, CRM & WhatsApp Automation",
      "Exclusive Broker & NRI / HNI Investor Network Outreach",
      "Priority 48-Hour Shoot-to-Ad Turnaround & Bi-Weekly Reviews",
    ],
  },
];

const PORTFOLIO_PROJECTS = [
  {
    title: "Santosh Complex",
    tag: "Live Case Study",
    url: "https://santoshcomplex.com",
    urlLabel: "santoshcomplex.com",
    description:
      "End-to-end real estate digital execution — custom project website, Instagram promotional videos, and targeted buyer lead generation.",
    deliverables: ["Project Website", "Instagram Videos", "Lead Generation"],
    live: true,
  },
  {
    title: "Upcoming Residential Showcase",
    tag: "Next Slot",
    url: "#contact",
    urlLabel: "Reserve Showcase",
    description:
      "Ready for our next residential township or apartment launch — complete with 3D layout, drone reels, and full-funnel Meta Ads.",
    deliverables: ["3D Layout", "Drone Shoot", "Meta Ads + Calling"],
    live: false,
  },
  {
    title: "Upcoming Commercial Project",
    tag: "Next Slot",
    url: "#contact",
    urlLabel: "Reserve Showcase",
    description:
      "Built for retail hubs, plazas, and commercial complexes looking for high-impact branding, influencer walkthroughs, and investor leads.",
    deliverables: ["Project Branding", "Influencer Reels", "Lead Funnel"],
    live: false,
  },
];

const FAQS = [
  {
    q: "Is the custom project website really FREE in the ₹90,000 plan?",
    a: "Yes. When you onboard on our ₹90,000 Complete Project Accelerator, we design and build your dedicated mobile-optimized project website (typically ₹40,000+ standalone value) at zero additional cost — domain-ready and wired for lead capture.",
  },
  {
    q: "How is the ₹30,000 Meta Ad spend handled?",
    a: "Out of the ₹90,000 total monthly budget, ₹30,000 goes directly toward your Meta (Facebook & Instagram) ad spend from your side, ₹45,000 covers complete digital, ads, social & sales management, and ₹15,000 covers 4 monthly videos, drone shoots, influencer & editing.",
  },
  {
    q: "Do we need to hire our own drone operator or anchor/influencer?",
    a: "No. Our ₹15,000 content production unit includes aerial drone cinematography, on-camera influencer/presenter hosting, full shoot direction, and crisp vertical/horizontal edits — 4 promotional videos every month.",
  },
  {
    q: "How quickly can our project go live and start generating leads?",
    a: "Within the first 2 weeks, your branding, 3D layout, free website, and first batch of drone & influencer videos are ready. Meta Ads and dedicated sales calling kick off immediately after so qualified inquiries start flowing in Month 1.",
  },
];

export function BxplorExperience() {
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollProgressRef = useRef<number>(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const [formState, setFormState] = useState({
    name: "",
    contact: "",
    project: "",
    plan: "Complete Project Accelerator (₹90,000 / mo · Free Website)",
  });
  const [submitted, setSubmitted] = useState(false);

  // Silky-smooth Lenis scrolling synced cleanly with GSAP ScrollTrigger
  useEffect(() => {
    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (prefersReduced) return;

    const lenis = new Lenis({
      lerp: 0.09,
      smoothWheel: true,
      wheelMultiplier: 0.95,
      touchMultiplier: 1.25,
    });

    lenis.on("scroll", ScrollTrigger.update);

    const tick = (time: number) => {
      lenis.raf(time * 1000);
    };
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    // Smooth anchor navigation through Lenis
    const handleAnchorClick = (e: MouseEvent) => {
      const target = (e.target as HTMLElement | null)?.closest('a[href^="#"]');
      if (!target) return;
      const href = target.getAttribute("href");
      if (!href || href === "#") return;
      const dest = document.querySelector(href);
      if (dest) {
        e.preventDefault();
        lenis.scrollTo(dest as HTMLElement, { offset: -72, duration: 1.15 });
      }
    };
    document.addEventListener("click", handleAnchorClick);

    // Recalculate ScrollTrigger positions once web fonts finish loading
    if (document.fonts?.ready) {
      document.fonts.ready.then(() => ScrollTrigger.refresh());
    }

    return () => {
      document.removeEventListener("click", handleAnchorClick);
      gsap.ticker.remove(tick);
      lenis.destroy();
    };
  }, []);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      // Desktop: silky real-time scroll-scrubbed directional glides (left, right, top, bottom)
      mm.add(
        "(min-width: 768px) and (prefers-reduced-motion: no-preference)",
        () => {
          gsap.from(".hero-enter", {
            y: 26,
            opacity: 0,
            duration: 0.95,
            stagger: 0.09,
            ease: "power4.out",
            force3D: true,
            clearProps: "transform",
          });

          if (containerRef.current) {
            ScrollTrigger.create({
              trigger: containerRef.current,
              start: "top top",
              end: "bottom bottom",
              scrub: 0.9,
              onUpdate: (self) => {
                scrollProgressRef.current = self.progress;
              },
            });
          }

          const animateScrub = (
            selector: string,
            fromVars: gsap.TweenVars,
            endPos: string,
            scrubVal: number
          ) => {
            const els = gsap.utils.toArray<HTMLElement>(selector);
            els.forEach((el) => {
              gsap.fromTo(el, fromVars, {
                x: 0,
                y: 0,
                scale: 1,
                opacity: 1,
                ease: "none",
                force3D: true,
                scrollTrigger: {
                  trigger: el,
                  start: "top 95%",
                  end: endPos,
                  scrub: scrubVal,
                  invalidateOnRefresh: true,
                },
              });
            });
          };

          animateScrub(".swipe-top", { y: -42, opacity: 0 }, "top 66%", 1.0);
          animateScrub(
            ".swipe-left",
            { x: -110, y: 24, scale: 0.96, opacity: 0 },
            "top 58%",
            1.15
          );
          animateScrub(
            ".swipe-right",
            { x: 110, y: 24, scale: 0.96, opacity: 0 },
            "top 58%",
            1.15
          );
          animateScrub(
            ".swipe-bottom",
            { y: 82, scale: 0.96, opacity: 0 },
            "top 60%",
            1.15
          );
        }
      );

      // Mobile: buttery scroll-scrubbed glides tuned for touch screens (zero stutter/overflow)
      mm.add(
        "(max-width: 767px) and (prefers-reduced-motion: no-preference)",
        () => {
          gsap.from(".hero-enter", {
            y: 18,
            opacity: 0,
            duration: 0.72,
            stagger: 0.07,
            ease: "power3.out",
            force3D: true,
            clearProps: "transform",
          });

          if (containerRef.current) {
            ScrollTrigger.create({
              trigger: containerRef.current,
              start: "top top",
              end: "bottom bottom",
              scrub: 0.65,
              onUpdate: (self) => {
                scrollProgressRef.current = self.progress;
              },
            });
          }

          const cards = gsap.utils.toArray<HTMLElement>(
            ".swipe-top, .swipe-left, .swipe-bottom, .swipe-right"
          );
          cards.forEach((el) => {
            const isLeft = el.classList.contains("swipe-left");
            const isRight = el.classList.contains("swipe-right");
            const isTop = el.classList.contains("swipe-top");

            gsap.fromTo(
              el,
              {
                x: isLeft ? -44 : isRight ? 44 : 0,
                y: isTop ? -26 : 44,
                scale: 0.96,
                opacity: 0,
              },
              {
                x: 0,
                y: 0,
                scale: 1,
                opacity: 1,
                ease: "none",
                force3D: true,
                scrollTrigger: {
                  trigger: el,
                  start: "top 95%",
                  end: "top 64%",
                  scrub: 0.85,
                  invalidateOnRefresh: true,
                },
              }
            );
          });
        }
      );

      return () => mm.revert();
    },
    { scope: containerRef }
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.name.trim() || !formState.contact.trim()) return;
    setSubmitted(true);
  };

  return (
    <div
      ref={containerRef}
      className="relative min-h-screen overflow-x-clip bg-[#030B17] pb-20 text-[#F8FAFC] md:pb-0"
    >
      {/* Fixed Full-Viewport Rotating 3D >X Emblem Background */}
      <div
        aria-hidden="true"
        className="bx-grid-bg pointer-events-none fixed inset-0 z-0 h-[100dvh] w-full overflow-hidden bg-[#030B17]"
      >
        <div className="pointer-events-none absolute left-1/2 top-1/2 h-[320px] w-[320px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#12A8F6]/22 blur-[110px] sm:h-[580px] sm:w-[580px] sm:blur-[125px]" />
        <div className="h-full w-full opacity-95">
          <HeroCanvasWrapper scrollProgressRef={scrollProgressRef} />
        </div>
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(3,11,23,0.06)_0%,rgba(3,11,23,0.44)_68%,rgba(3,11,23,0.82)_100%)]" />
      </div>
      {/* Minimalist Navigation */}
      <header className="fixed inset-x-0 top-0 z-50 border-b border-white/[0.06] bg-[#030B17]/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:h-18 sm:px-6 lg:px-10">
          <a href="#hero" className="flex items-center">
            <BxplorLogo className="h-7 w-auto sm:h-8" />
          </a>

          <nav
            aria-label="Primary"
            className="hidden items-center gap-8 text-sm font-medium text-slate-300 md:flex"
          >
            <a href="#services" className="transition-colors hover:text-white">
              Services
            </a>
            <a href="#free-website" className="transition-colors hover:text-[#38BDF8]">
              Free Website
            </a>
            <a href="#packages" className="transition-colors hover:text-white">
              Packages
            </a>
            <a href="#portfolio" className="transition-colors hover:text-white">
              Portfolio
            </a>
            <Link
              href="/santosh-complex"
              className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-400/10 px-3 py-1 text-xs font-semibold text-amber-300 transition hover:bg-amber-400/20"
            >
              Santosh Complex 3D
            </Link>
            <Link
              href="/99-heights"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#12A8F6]/40 bg-[#12A8F6]/10 px-3 py-1 text-xs font-semibold text-[#38BDF8] transition hover:bg-[#12A8F6]/20"
            >
              99 Heights 3D
            </Link>
            <a href="#faq" className="transition-colors hover:text-white">
              FAQ
            </a>
          </nav>

          <a
            href="#contact"
            className="bx-btn bx-btn-glass hidden items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold md:inline-flex"
          >
            Book a Pitch
            <ArrowUpRight className="h-4 w-4 text-[#38BDF8]" />
          </a>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle menu"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-white/10 text-slate-200 md:hidden"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="border-t border-white/10 bg-[#051020]/95 px-5 py-5 backdrop-blur-lg md:hidden">
            <div className="flex flex-col gap-4 text-base font-medium text-slate-200">
              <a href="#services" onClick={() => setMobileMenuOpen(false)}>
                Services
              </a>
              <a
                href="#free-website"
                onClick={() => setMobileMenuOpen(false)}
                className="text-[#38BDF8]"
              >
                Free Website Offer
              </a>
              <a href="#packages" onClick={() => setMobileMenuOpen(false)}>
                Packages (₹60K / ₹90K / ₹1.45L)
              </a>
              <a href="#portfolio" onClick={() => setMobileMenuOpen(false)}>
                Portfolio (Santosh Complex)
              </a>
              <Link
                href="/santosh-complex"
                onClick={() => setMobileMenuOpen(false)}
                className="text-amber-300"
              >
                Santosh Complex 3D Walkthrough
              </Link>
              <Link
                href="/99-heights"
                onClick={() => setMobileMenuOpen(false)}
                className="text-[#38BDF8]"
              >
                99 Heights 3D Walkthrough
              </Link>
              <a href="#faq" onClick={() => setMobileMenuOpen(false)}>
                FAQ
              </a>
              <a
                href="#contact"
                onClick={() => setMobileMenuOpen(false)}
                className="bx-btn bx-btn-glass mt-2 inline-flex items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-semibold"
              >
                Book a Pitch
                <ArrowUpRight className="h-4 w-4 text-[#38BDF8]" />
              </a>
            </div>
          </div>
        )}
      </header>

      <main className="relative z-10">
        {/* HERO — Open 3D >X stage with compact frosted-glass card */}
        <section
          id="hero"
          className="relative flex min-h-[92dvh] flex-col justify-end overflow-hidden px-4 pb-8 pt-24 sm:min-h-screen sm:px-6 sm:pb-12 sm:pt-28 lg:px-10"
        >
          <div className="relative z-10 mx-auto w-full max-w-2xl">
            <div className="hero-enter rounded-3xl border border-[#12A8F6]/35 bg-[#041022]/42 px-5 py-6 text-center shadow-[0_24px_80px_-20px_rgba(18,168,246,0.34),inset_0_1px_0_rgba(255,255,255,0.2)] backdrop-blur-xl sm:px-9 sm:py-7">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[#12A8F6]/35 bg-[#030B17]/55 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.2em] text-[#38BDF8] sm:text-[11px]">
                <Building2 className="h-3 w-3 shrink-0" />
                Real Estate 3D &amp; Growth Agency
              </div>

              <h1 className="mt-3 font-display text-2xl leading-[1.12] font-bold tracking-tight text-white drop-shadow-[0_4px_20px_rgba(3,11,23,0.8)] sm:text-4xl">
                Real estate projects into{" "}
                <span className="text-[#12A8F6]">sold-out brands.</span>
              </h1>

              <p className="mx-auto mt-2.5 max-w-lg text-xs leading-relaxed text-slate-300 sm:text-sm">
                3D layouts, drone &amp; influencer reels, Meta Ads, plus a{" "}
                <a
                  href="#free-website"
                  className="font-semibold text-[#38BDF8] underline decoration-[#12A8F6]/50 underline-offset-4 hover:text-white"
                >
                  FREE project website
                </a>
                .
              </p>

              <div className="mt-5 flex w-full flex-col items-center justify-center gap-2.5 sm:flex-row sm:gap-3.5">
                <a
                  href="#packages"
                  className="bx-btn bx-btn-glass inline-flex w-full items-center justify-center gap-2 rounded-full px-6 py-3 text-xs font-semibold sm:w-auto sm:text-sm"
                >
                  Claim Free Website Plan
                  <ArrowRight className="h-4 w-4 text-[#38BDF8]" />
                </a>
                <a
                  href="#portfolio"
                  className="bx-btn bx-btn-glass-subtle inline-flex w-full items-center justify-center gap-2 rounded-full px-6 py-3 text-xs font-semibold sm:w-auto sm:text-sm"
                >
                  See Santosh Complex
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* SERVICES */}
        <section
          id="services"
          className="reveal-section scroll-mt-20 overflow-x-hidden border-t border-white/[0.06] py-20 sm:py-24 lg:py-32"
        >
          <div className="mx-auto max-w-7xl px-5 sm:px-6 lg:px-10">
            {/* Key Offer & Snapshot Strip (shifted cleanly below hero stage) */}
            <div className="swipe-bottom mb-14 flex flex-col items-center gap-5 sm:mb-16">
              <a
                href="#free-website"
                className="inline-flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-[#12A8F6]/45 bg-[#12A8F6]/12 px-4 py-2.5 text-center text-xs font-medium text-white backdrop-blur-md transition-colors hover:border-[#38BDF8] hover:bg-[#12A8F6]/20 sm:rounded-full sm:px-5 sm:text-sm"
              >
                <Gift className="h-4 w-4 shrink-0 text-[#38BDF8]" />
                <span>
                  <strong className="text-[#38BDF8]">FREE Custom Project Website</strong>{" "}
                  (Worth ₹40,000+) included with our ₹90K Launch Accelerator
                </span>
                <ArrowRight className="hidden h-3.5 w-3.5 text-[#38BDF8] sm:inline" />
              </a>

              <div className="grid w-full max-w-3xl grid-cols-3 gap-3 rounded-2xl border border-white/10 bg-[#071426]/75 px-3 py-4 text-center backdrop-blur-md sm:gap-6 sm:px-6 sm:py-5">
                <div>
                  <p className="font-display text-lg font-bold text-white sm:text-2xl">
                    360°
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-300 sm:text-xs">
                    Brand to Calling
                  </p>
                </div>
                <div className="border-x border-white/10 px-2">
                  <p className="font-display text-lg font-bold text-white sm:text-2xl">
                    4 Reels
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-300 sm:text-xs">
                    Drone + Influencer
                  </p>
                </div>
                <div>
                  <p className="font-display text-lg font-bold text-[#38BDF8] sm:text-2xl">
                    Included
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-300 sm:text-xs">
                    Free Project Website
                  </p>
                </div>
              </div>
            </div>
            <div className="swipe-top max-w-2xl">
              <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#12A8F6]">
                What We Deliver
              </p>
              <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl lg:text-5xl">
                Everything a real estate launch needs.
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-slate-400 sm:text-base">
                No juggling separate agencies for shoots, ads, websites, and
                calling. One coordinated combo built to generate qualified site
                visits.
              </p>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-5 sm:mt-14 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
              {SERVICES.map((service, idx) => {
                const Icon = service.icon;
                const dirClass =
                  idx % 3 === 0
                    ? "swipe-left"
                    : idx % 3 === 1
                    ? "swipe-bottom"
                    : "swipe-right";
                return (
                  <article
                    key={service.title}
                    className={`${dirClass} bx-card rounded-2xl border border-white/[0.08] bg-[#071426]/82 p-6 backdrop-blur-md sm:p-7`}
                  >
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#12A8F6]/25 bg-[#12A8F6]/10 text-[#38BDF8]">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="mt-5 font-display text-lg font-bold text-white sm:mt-6 sm:text-xl">
                      {service.title}
                    </h3>
                    <p className="mt-2.5 text-sm leading-relaxed text-slate-400">
                      {service.description}
                    </p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* OLD WAY VS BXPLOR SYSTEM */}
        <section className="reveal-section overflow-x-hidden border-t border-white/[0.06] bg-[#040E1E]/38 py-20 sm:py-24">
          <div className="mx-auto max-w-7xl px-5 sm:px-6 lg:px-10">
            <div className="swipe-top max-w-2xl">
              <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#12A8F6]">
                Why Developers Switch
              </p>
              <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
                Built for site visits — not vanity likes.
              </h2>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-5 lg:grid-cols-2 lg:gap-6">
              {/* Old Way */}
              <div className="swipe-left rounded-3xl border border-white/[0.07] bg-[#071426]/75 p-6 backdrop-blur-md sm:p-8">
                <p className="font-mono text-xs uppercase tracking-wider text-slate-400">
                  Traditional Real Estate Marketing
                </p>
                <ul className="mt-6 space-y-4">
                  {COMPARISON_ROWS.map((row) => (
                    <li
                      key={row.oldWay}
                      className="flex items-start gap-3 text-sm text-slate-400"
                    >
                      <X className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                      <span>{row.oldWay}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Bxplor Way */}
              <div className="swipe-right rounded-3xl border border-[#12A8F6]/45 bg-gradient-to-br from-[#0A203E]/90 to-[#061326]/90 p-6 backdrop-blur-md sm:p-8">
                <p className="font-mono text-xs uppercase tracking-wider text-[#38BDF8]">
                  The Bxplor Real Estate System
                </p>
                <ul className="mt-6 space-y-4">
                  {COMPARISON_ROWS.map((row) => (
                    <li
                      key={row.bxplorWay}
                      className="flex items-start gap-3 text-sm font-medium text-white"
                    >
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#12A8F6]" />
                      <span>{row.bxplorWay}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* FREE WEBSITE VALUE SPOTLIGHT */}
        <section
          id="free-website"
          className="reveal-section scroll-mt-20 overflow-x-hidden border-t border-white/[0.06] py-20 sm:py-24"
        >
          <div className="mx-auto max-w-7xl px-5 sm:px-6 lg:px-10">
            <div className="swipe-bottom relative overflow-hidden rounded-3xl border border-[#12A8F6]/45 bg-gradient-to-br from-[#092140]/88 via-[#06152B]/88 to-[#030B17]/88 p-6 shadow-[0_24px_90px_-30px_rgba(18,168,246,0.45)] backdrop-blur-md sm:p-10 lg:p-12">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[#12A8F6]/20 blur-[90px]"
              />

              <div className="relative z-10 grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
                <div className="lg:col-span-7">
                  <span className="inline-flex items-center gap-2 rounded-full bg-[#12A8F6] px-3.5 py-1 font-mono text-[11px] font-bold uppercase tracking-wider text-[#030B17]">
                    <Gift className="h-3.5 w-3.5" />
                    Complimentary Launch Bonus
                  </span>

                  <h2 className="mt-5 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
                    Get a Custom Project Website{" "}
                    <span className="text-[#38BDF8]">100% FREE</span> with our
                    ₹90,000 Accelerator.
                  </h2>

                  <p className="mt-4 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
                    Other agencies charge ₹40,000+ just to build a property
                    website before running a single ad. With Bxplor, your
                    dedicated, fast-loading project website is built completely
                    free when you launch on our flagship monthly plan.
                  </p>

                  <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {[
                      "Dedicated Project Landing Page & Domain Setup",
                      "Interactive 3D Layout & Brochure Showcase",
                      "Mobile-First Speed for Meta Ad Traffic",
                      "Direct Lead Capture & Calling Integration",
                    ].map((perk) => (
                      <div
                        key={perk}
                        className="flex items-start gap-2.5 text-sm text-slate-100"
                      >
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#38BDF8]" />
                        <span>{perk}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-white/10 bg-[#030B17]/80 p-6 backdrop-blur-md lg:col-span-5">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
                    Website Value Breakdown
                  </p>
                  <div className="mt-4 space-y-3 text-sm">
                    <div className="flex items-center justify-between border-b border-white/[0.07] pb-2.5">
                      <span className="text-slate-300">Custom Real Estate UI &amp; Code</span>
                      <span className="font-mono text-slate-500 line-through">₹25,000</span>
                    </div>
                    <div className="flex items-center justify-between border-b border-white/[0.07] pb-2.5">
                      <span className="text-slate-300">3D Layout &amp; Mobile Optimization</span>
                      <span className="font-mono text-slate-500 line-through">₹15,000</span>
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <span className="font-semibold text-white">With ₹90K Accelerator</span>
                      <span className="rounded-full bg-[#12A8F6]/20 px-3 py-1 font-mono text-xs font-bold uppercase tracking-wider text-[#38BDF8]">
                        Included Free
                      </span>
                    </div>
                  </div>

                  <a
                    href="#packages"
                    className="bx-btn bx-btn-glass mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-semibold"
                  >
                    See ₹90K Breakdown
                    <ArrowRight className="h-4 w-4 text-[#38BDF8]" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* PACKAGES / COMBO PLANS */}
        <section
          id="packages"
          className="reveal-section scroll-mt-20 overflow-x-hidden border-t border-white/[0.06] bg-[#040E1E]/38 py-20 sm:py-24 lg:py-32"
        >
          <div className="mx-auto max-w-7xl px-5 sm:px-6 lg:px-10">
            <div className="swipe-top flex flex-col justify-between gap-5 md:flex-row md:items-end">
              <div>
                <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#12A8F6]">
                  Standardized Combos
                </p>
                <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl lg:text-5xl">
                  Clear monthly plans built for ROI.
                </h2>
              </div>
              <p className="max-w-md text-sm leading-relaxed text-slate-400">
                Transparent breakdown of digital management, content production,
                and ad spend — with a complimentary website on our flagship
                accelerator.
              </p>
            </div>

            <div className="mt-12 grid grid-cols-1 items-stretch gap-6 sm:mt-14 lg:grid-cols-3 lg:items-center lg:gap-7">
              {PACKAGES.map((pkg, idx) => {
                const dirClass =
                  idx === 0
                    ? "swipe-left"
                    : idx === 1
                    ? "swipe-bottom"
                    : "swipe-right";
                return (
                  <article
                    key={pkg.id}
                    className={`${dirClass} bx-card relative flex flex-col justify-between rounded-3xl border p-6 sm:p-7 lg:p-8 ${
                      pkg.highlighted
                        ? "z-10 border-[#12A8F6]/75 bg-gradient-to-b from-[#0C2548]/92 via-[#091D3A]/92 to-[#061326]/92 shadow-[0_30px_95px_-22px_rgba(18,168,246,0.48)] ring-1 ring-[#12A8F6]/45 backdrop-blur-md lg:-my-4 lg:py-10"
                        : "border-white/[0.09] bg-[#071426]/84 backdrop-blur-md"
                    }`}
                  >
                    <div>
                      {pkg.badge && (
                        <div className="mb-4">
                          <span
                            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1 font-mono text-[11px] font-semibold ${
                              pkg.highlighted
                                ? "bg-[#12A8F6] text-[#030B17]"
                                : "border border-white/15 bg-white/[0.06] text-slate-200"
                            }`}
                          >
                            <Sparkles className="h-3 w-3 shrink-0" />
                            {pkg.badge}
                          </span>
                        </div>
                      )}
                      <h3 className="font-display text-xl font-bold text-white">
                        {pkg.name}
                      </h3>

                      <div className="mt-5 flex items-baseline gap-1.5">
                        <span className="font-display text-4xl font-bold tracking-tight text-white">
                          {pkg.price}
                        </span>
                        <span className="text-sm text-slate-400">
                          {pkg.cadence}
                        </span>
                      </div>

                      <p className="mt-3 text-sm leading-relaxed text-slate-300">
                        {pkg.subtitle}
                      </p>

                      {pkg.freeWebsiteBonus && (
                        <div className="mt-5 flex items-center gap-2.5 rounded-xl border border-[#12A8F6]/45 bg-[#12A8F6]/15 px-3.5 py-2.5 text-xs font-semibold text-[#38BDF8]">
                          <Gift className="h-4 w-4 shrink-0" />
                          <span>FREE Project Website Included (Worth ₹40,000+)</span>
                        </div>
                      )}

                      {pkg.breakdown && (
                        <div className="mt-5 space-y-2 rounded-2xl border border-white/[0.08] bg-[#030B17]/75 p-4">
                          <p className="font-mono text-[10px] uppercase tracking-wider text-[#38BDF8]">
                            Cost Breakdown
                          </p>
                          {pkg.breakdown.map((row) => (
                            <div
                              key={row.label}
                              className="flex items-center justify-between gap-2 text-xs"
                            >
                              <span className="text-slate-400">{row.label}</span>
                              <span className="shrink-0 font-mono font-medium text-white">
                                {row.amount}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      <ul className="mt-6 space-y-3 border-t border-white/[0.08] pt-6">
                        {pkg.features.map((feat) => (
                          <li
                            key={feat}
                            className="flex items-start gap-3 text-sm text-slate-200"
                          >
                            <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#12A8F6]" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <a
                      href="#contact"
                      onClick={() =>
                        setFormState((s) => ({
                          ...s,
                          plan: `${pkg.name} (${pkg.price} ${pkg.cadence})`,
                        }))
                      }
                      className={`bx-btn mt-8 inline-flex w-full items-center justify-center gap-2 rounded-full px-6 py-3.5 text-sm font-semibold ${
                        pkg.highlighted
                          ? "bx-btn-glass"
                          : "bx-btn-glass-subtle"
                      }`}
                    >
                      Select {pkg.name}
                      <ArrowRight className="h-4 w-4" />
                    </a>
                  </article>
                );
              })}
            </div>

            <p className="swipe-bottom mt-8 text-center text-xs text-slate-400 sm:text-sm">
              Need digital, Meta Ads &amp; sales management only (without monthly
              shoots)? Custom management plans start at{" "}
              <span className="font-mono font-semibold text-white">
                ₹45,000 / month
              </span>
              .
            </p>
          </div>
        </section>

        {/* 30-DAY EXECUTION ROADMAP */}
        <section className="reveal-section overflow-x-hidden border-t border-white/[0.06] py-20 sm:py-24">
          <div className="mx-auto max-w-7xl px-5 sm:px-6 lg:px-10">
            <div className="swipe-top max-w-2xl">
              <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#12A8F6]">
                30-Day Launch System
              </p>
              <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
                From onboarding to live site visits.
              </h2>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {LAUNCH_ROADMAP.map((step, idx) => {
                const dirClass =
                  idx === 0
                    ? "swipe-left"
                    : idx === 3
                    ? "swipe-right"
                    : "swipe-bottom";
                return (
                  <div
                    key={step.week}
                    className={`${dirClass} rounded-2xl border border-white/[0.08] bg-[#071426]/75 p-6`}
                  >
                    <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[#12A8F6]">
                      {step.week}
                    </span>
                    <h3 className="mt-3 font-display text-lg font-bold text-white">
                      {step.title}
                    </h3>
                    <p className="mt-2.5 text-sm leading-relaxed text-slate-400">
                      {step.detail}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* PORTFOLIO */}
        <section
          id="portfolio"
          className="reveal-section scroll-mt-20 overflow-x-hidden border-t border-white/[0.06] bg-[#040E1E]/38 py-20 sm:py-24 lg:py-32"
        >
          <div className="mx-auto max-w-7xl px-5 sm:px-6 lg:px-10">
            <div className="swipe-top max-w-2xl">
              <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#12A8F6]">
                Portfolio
              </p>
              <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl lg:text-5xl">
                Real estate projects we&apos;ve powered.
              </h2>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-3">
              {PORTFOLIO_PROJECTS.map((item, idx) => {
                const dirClass =
                  idx === 0
                    ? "swipe-left"
                    : idx === 1
                    ? "swipe-bottom"
                    : "swipe-right";
                return (
                  <article
                    key={item.title}
                    className={`${dirClass} bx-card flex flex-col justify-between rounded-3xl border p-6 sm:p-7 ${
                      item.live
                        ? "border-[#12A8F6]/45 bg-gradient-to-br from-[#091D38]/90 to-[#061224]/90 backdrop-blur-md"
                        : "border-white/[0.08] bg-[#071426]/82 backdrop-blur-md"
                    }`}
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <span
                          className={`rounded-full px-3 py-1 font-mono text-[11px] ${
                            item.live
                              ? "border border-[#12A8F6]/30 bg-[#12A8F6]/15 text-[#38BDF8]"
                              : "border border-white/10 bg-white/[0.04] text-slate-400"
                          }`}
                        >
                          {item.tag}
                        </span>
                        {item.live && (
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-mono text-xs text-[#38BDF8] hover:underline"
                          >
                            {item.urlLabel}
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </div>

                      <h3 className="mt-5 font-display text-2xl font-bold text-white sm:mt-6">
                        {item.title}
                      </h3>
                      <p className="mt-3 text-sm leading-relaxed text-slate-400">
                        {item.description}
                      </p>
                    </div>

                    <div className="mt-7 border-t border-white/[0.08] pt-5">
                      <div className="flex flex-wrap gap-2">
                        {item.deliverables.map((d) => (
                          <span
                            key={d}
                            className="rounded-md bg-white/[0.04] px-2.5 py-1 font-mono text-[11px] text-slate-300"
                          >
                            {d}
                          </span>
                        ))}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* PITCH FAQ */}
        <section
          id="faq"
          className="reveal-section scroll-mt-20 overflow-x-hidden border-t border-white/[0.06] py-20 sm:py-24"
        >
          <div className="mx-auto max-w-4xl px-5 sm:px-6 lg:px-10">
            <div className="swipe-top text-center">
              <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#12A8F6]">
                Common Questions
              </p>
              <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
                Everything developers ask before onboarding.
              </h2>
            </div>

            <div className="swipe-bottom mt-10 space-y-3">
              {FAQS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div
                    key={item.q}
                    className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#071426]/84 backdrop-blur-md"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left sm:px-6 sm:py-5"
                    >
                      <span className="font-display text-sm font-semibold text-white sm:text-base">
                        {item.q}
                      </span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-[#38BDF8] transition-transform duration-200 ${
                          isOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="border-t border-white/[0.06] px-5 py-4 text-sm leading-relaxed text-slate-300 sm:px-6">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* CONTACT */}
        <section
          id="contact"
          className="reveal-section scroll-mt-20 overflow-x-hidden border-t border-white/[0.06] bg-[#040E1E]/38 py-20 sm:py-24 lg:py-32"
        >
          <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 px-5 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-10">
            <div className="swipe-left flex flex-col justify-between lg:col-span-5">
              <div>
                <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#12A8F6]">
                  Let&apos;s Talk
                </p>
                <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
                  Launch your real estate project with Bxplor.
                </h2>
                <p className="mt-4 text-sm leading-relaxed text-slate-400 sm:text-base">
                  Share your project name and preferred combo. We&apos;ll map
                  out your shoot schedule, 3D layout, free website, and Meta Ads
                  funnel.
                </p>

                <div className="mt-8 overflow-hidden rounded-2xl border border-white/10 bg-[#030B17]">
                  <div className="relative h-36 w-full sm:h-40">
                    <Image
                      src={bxplorLogoImg}
                      alt="Bxplor logo"
                      fill
                      className="object-contain p-4"
                      sizes="(max-width: 1024px) 100vw, 400px"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="swipe-right lg:col-span-7">
              <div className="rounded-3xl border border-white/10 bg-[#071426]/86 p-6 backdrop-blur-md sm:p-8 lg:p-10">
                {submitted ? (
                  <div className="py-8">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#12A8F6]/15 text-[#12A8F6]">
                      <CheckCircle2 className="h-6 w-6" />
                    </div>
                    <h3 className="mt-5 font-display text-2xl font-bold text-white">
                      Inquiry received, {formState.name}.
                    </h3>
                    <p className="mt-2 text-sm text-slate-300">
                      Selected combo:{" "}
                      <span className="text-[#38BDF8]">{formState.plan}</span>.
                      We will reach out on{" "}
                      <span className="text-white">{formState.contact}</span>.
                    </p>
                    <button
                      type="button"
                      onClick={() => setSubmitted(false)}
                      className="bx-btn bx-btn-glass-subtle mt-6 rounded-full px-5 py-2.5 text-xs font-semibold"
                    >
                      Submit Another Inquiry
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit} className="space-y-5">
                    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="bx-name"
                          className="block font-mono text-xs uppercase tracking-wider text-slate-400"
                        >
                          Your Name
                        </label>
                        <input
                          id="bx-name"
                          type="text"
                          required
                          value={formState.name}
                          onChange={(e) =>
                            setFormState((s) => ({ ...s, name: e.target.value }))
                          }
                          placeholder="Developer / Builder Name"
                          className="mt-2 w-full rounded-xl border border-white/10 bg-[#030B17] px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-[#12A8F6] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="bx-contact"
                          className="block font-mono text-xs uppercase tracking-wider text-slate-400"
                        >
                          Phone or Email
                        </label>
                        <input
                          id="bx-contact"
                          type="text"
                          required
                          value={formState.contact}
                          onChange={(e) =>
                            setFormState((s) => ({
                              ...s,
                              contact: e.target.value,
                            }))
                          }
                          placeholder="Phone or email"
                          className="mt-2 w-full rounded-xl border border-white/10 bg-[#030B17] px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-[#12A8F6] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="bx-project"
                          className="block font-mono text-xs uppercase tracking-wider text-slate-400"
                        >
                          Project Name &amp; City
                        </label>
                        <input
                          id="bx-project"
                          type="text"
                          value={formState.project}
                          onChange={(e) =>
                            setFormState((s) => ({
                              ...s,
                              project: e.target.value,
                            }))
                          }
                          placeholder="e.g. Santosh Complex"
                          className="mt-2 w-full rounded-xl border border-white/10 bg-[#030B17] px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-[#12A8F6] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="bx-plan"
                          className="block font-mono text-xs uppercase tracking-wider text-slate-400"
                        >
                          Combo Package
                        </label>
                        <select
                          id="bx-plan"
                          value={formState.plan}
                          onChange={(e) =>
                            setFormState((s) => ({ ...s, plan: e.target.value }))
                          }
                          className="mt-2 w-full rounded-xl border border-white/10 bg-[#030B17] px-4 py-3 text-sm text-white focus:border-[#12A8F6] focus:outline-none"
                        >
                          <option>
                            Complete Project Accelerator (₹90,000 / mo · Free Website)
                          </option>
                          <option>
                            Signature Dominance Suite (₹1,45,000 / mo)
                          </option>
                          <option>Growth &amp; Content Combo (₹60,000 / mo)</option>
                          <option>Digital &amp; Lead Engine (₹45,000 / mo)</option>
                        </select>
                      </div>
                    </div>

                    <button
                      type="submit"
                      className="bx-btn bx-btn-glass inline-flex w-full items-center justify-center gap-2 rounded-full px-7 py-3.5 text-sm font-semibold sm:w-auto"
                    >
                      Claim Free Pitch &amp; Website Plan
                      <ArrowRight className="h-4 w-4 text-[#38BDF8]" />
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="relative z-10 border-t border-white/[0.06] bg-[#030B17]/80 py-10 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 px-5 sm:flex-row sm:px-6 lg:px-10">
          <div className="flex flex-col items-center gap-3 sm:flex-row sm:gap-4">
            <BxplorLogo className="h-7 w-auto" />
            <span className="text-center text-xs text-slate-500 sm:text-left">
              © 2026 Bxplor. Real Estate Digital Growth &amp; Media Agency.
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-6 text-xs text-slate-400">
            <a href="#services" className="hover:text-white">
              Services
            </a>
            <a href="#free-website" className="hover:text-[#38BDF8]">
              Free Website
            </a>
            <a href="#packages" className="hover:text-white">
              Packages
            </a>
            <a href="#portfolio" className="hover:text-white">
              Portfolio
            </a>
            <a href="#hero" className="hover:text-[#12A8F6]">
              Top ↑
            </a>
          </div>
        </div>
      </footer>

      {/* Mobile Sticky Bottom Quick-Pitch Bar */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-[#030B17]/90 px-4 py-2.5 backdrop-blur-lg md:hidden">
        <div className="mx-auto flex max-w-md items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate font-mono text-[10px] uppercase tracking-wider text-[#38BDF8]">
              ₹90K Launch Offer
            </p>
            <p className="truncate text-xs font-semibold text-white">
              Free Website Included
            </p>
          </div>
          <a
            href="#contact"
            className="bx-btn bx-btn-glass shrink-0 rounded-full px-4 py-2 text-xs font-semibold"
          >
            Book Pitch
          </a>
        </div>
      </div>
    </div>
  );
}
