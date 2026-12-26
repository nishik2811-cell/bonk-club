import Image from "next/image";
import { PLACES, type Place } from "./art";
import { Top } from "./top";

// The top of each page: a strip of its painting, with the menu and heading over it.
export function Hero({ on, bare, children }: { on: Place; bare?: boolean; children: React.ReactNode }) {
  const p = PLACES[on];
  return <div className="hero on-art" data-cursor="ONE DAY AT A TIME"><Image className="art" src={p.src} alt="" fill sizes="(max-width: 760px) 100vw, 60vw" placeholder="blur" priority style={{ objectPosition: p.top }} />{bare ? <span /> : <Top on={on} />}<div>{children}</div></div>;
}
// Signing in and joining: the pink cloud, with the form on a card.
export function Door({ children }: { children: React.ReactNode }) {
  const p = PLACES.study;
  return <div className="door"><Image className="art" src={p.src} alt="" fill sizes="(max-width: 760px) 100vw, 60vw" placeholder="blur" priority style={{ objectPosition: "55% 45%" }} /><section className="narrow">{children}</section><p className="credit">{p.by}</p></div>;
}
