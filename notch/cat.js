// The portfolio's cat, living in the notch.
// Part 1 (the art) is copied from portfolio_formal/cat.js; only the two
// drawScarf() calls are new, so the head sits in front of the scarf.
// Part 2 (behaviour) is a port: its idle ideas come from desksprite
// (github.com/welltilln/desksprite, MIT), as credited there.
(function () {
  "use strict";

  const W = 220;
  const H = 180;
  // Spare room around the 220x180 drawing so a swinging or curled tail
  // isn't clipped at the canvas edge. CSS scales the canvas back up by the
  // same ratio (see .cat in styles.css), so the cat stays the same size and
  // position, and all the layout maths here still works in the old box.
  const PAD = 20;

  // Warm, light palette, chosen to read clearly against the midnight-blue
  // world rather than blending into it.
  const FUR = "#f4ecda"; // warm ivory
  const FUR_SHADE = "#d9d3e0"; // pale cool-gray, belly/haunch shading
  const FUR_FAR = "#e0d4bf"; // the same ivory in shadow, for the legs on the far side
  const ACCENT = "#c3b7dc"; // lavender-gray, ears/tail tip/paw pads
  const EYE = "#8fd8ff"; // icy blue
  const NOSE = "#c9a0c2"; // muted lavender-rose
  const COLLAR = "#b8a6f2"; // lavender

  // The tail as a chain of short segments from the base (at the current
  // origin). Each segment turns a little (turnDeg over the whole tail) plus
  // a wave that travels from base to tip and grows toward the tip, so it
  // ripples like a real tail rather than swinging as one stiff piece. It
  // tapers, with the lavender tip on the last quarter.
  // tipCurl (degrees) bends only the last third, so the tip can lift and
  // hook over on its own while the rest of the tail lies still.
  // lag (degrees) bends the tail more and more toward the tip, so when the
  // body moves the tip trails behind it like a real tail's weight.
  function drawTail(ctx, startDeg, turnDeg, n, segLen, wave, time, width = 15, speed = 2.1, tipCurl = 0, lag = 0) {
    let x = 0;
    let y = 0;
    let a = (startDeg * Math.PI) / 180;
    const pts = [[0, 0]];
    for (let i = 1; i <= n; i++) {
      const k = i / n;
      a += ((turnDeg / n) * Math.PI) / 180 + (Math.sin(time * speed - i * 0.6) * wave * k * Math.PI) / 180;
      if (k > 0.66) a += (tipCurl / (n / 3) * Math.PI) / 180;
      a += ((lag * 2 * k) / n * Math.PI) / 180;
      x += Math.cos(a) * segLen;
      y += Math.sin(a) * segLen;
      pts.push([x, y]);
    }
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (let i = 1; i <= n; i++) {
      const k = i / n;
      ctx.strokeStyle = k > 0.75 ? ACCENT : FUR;
      ctx.lineWidth = width * (1 - 0.4 * k);
      ctx.beginPath();
      ctx.moveTo(pts[i - 1][0], pts[i - 1][1]);
      ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.stroke();
    }
  }

  function fillPath(ctx, color, build) {
    ctx.fillStyle = color;
    ctx.beginPath();
    build();
    ctx.fill();
  }

  function shade(ctx, alpha, build) {
    ctx.save();
    ctx.globalAlpha = alpha;
    fillPath(ctx, FUR_SHADE, build);
    ctx.restore();
  }

  // The cat's head, shared by both views so it is always the same cat.
  // turn 0 faces you; turn 1 is a three-quarter view toward +x (the way it
  // walks), with the face slid forward and the far eye and ear narrower.
  function drawHead(ctx, cx, headY, s, turn) {
    if (turn < 0) {
      // turned the other way: the same drawing, mirrored about the head
      ctx.save();
      ctx.translate(cx * 2, 0);
      ctx.scale(-1, 1);
      drawHead(ctx, cx, headY, Object.assign({}, s, { lookX: -s.lookX }), -turn);
      ctx.restore();
      return;
    }
    turn = Math.min(1, turn);
    fillPath(ctx, FUR, () => ctx.ellipse(cx, headY, 40, 36, 0, 0, Math.PI * 2));
    if (s.phones) { // headphones: the band goes over the head, behind the ears
      ctx.strokeStyle = "#8f78e0"; ctx.lineWidth = 7; ctx.lineCap = "round"; ctx.beginPath();
      ctx.ellipse(cx + 5 * turn, headY + 2, 40 - 9 * turn, 39, 0, Math.PI, (2 - 0.2 * turn) * Math.PI); ctx.stroke();
    }

    // ears, upright; while turned, both slide forward and the far one narrows
    const earShift = s.earFlat ? 4 : 0;
    const tw = s.earTwitch || 0;
    const fx = cx + 9 * turn; // far (left) ear
    const nx = cx + 4 * turn; // near (right) ear
    const farW = 1 - 0.3 * turn;
    fillPath(ctx, FUR, () => {
      ctx.moveTo(fx - 34 * farW, headY - 16 + earShift);
      ctx.lineTo(fx - 24 * farW - 7 * tw, headY - 58 + earShift * 0.5 + 9 * tw);
      ctx.lineTo(fx - 2, headY - 20 + earShift);
      ctx.closePath();
    });
    fillPath(ctx, FUR, () => {
      ctx.moveTo(nx + 34, headY - 16 + earShift);
      ctx.lineTo(nx + 24, headY - 58 + earShift * 0.5);
      ctx.lineTo(nx + 2, headY - 20 + earShift);
      ctx.closePath();
    });
    fillPath(ctx, ACCENT, () => {
      ctx.moveTo(fx - 27 * farW, headY - 22 + earShift);
      ctx.lineTo(fx - 21 * farW - 6 * tw, headY - 46 + earShift * 0.5 + 8 * tw);
      ctx.lineTo(fx - 9, headY - 24 + earShift);
      ctx.closePath();
    });
    fillPath(ctx, ACCENT, () => {
      ctx.moveTo(nx + 27, headY - 22 + earShift);
      ctx.lineTo(nx + 21, headY - 46 + earShift * 0.5);
      ctx.lineTo(nx + 9, headY - 24 + earShift);
      ctx.closePath();
    });

    // cheek shading
    shade(ctx, 0.35, () => ctx.ellipse(cx + 10 * turn, headY + 16, 30 - 4 * turn, 14, 0, 0, Math.PI * 2));

    // a padded cup on each side, behind the eyes; turning hides the far one
    if (s.phones) for (const [px, w] of [[cx - 40 + 13 * turn, 1], [cx + 40, 1 - turn]]) {
      fillPath(ctx, "#8f78e0", () => ctx.ellipse(px, headY + 4, 10 * w, 15, 0, 0, Math.PI * 2));
      fillPath(ctx, "#cbbdf7", () => ctx.ellipse(px, headY + 4, 5 * w, 9, 0, 0, Math.PI * 2));
    }

    // eyes
    const eyeY = headY - 2;
    [
      { ox: -15 + 11 * turn, w: 7 * (1 - 0.3 * turn) },
      { ox: 15 + 11 * turn, w: 7 },
    ].forEach(({ ox, w }) => {
      const ex = cx + ox + s.lookX;
      const ey = eyeY + s.lookY;
      if (s.blink) {
        ctx.strokeStyle = "#5c5470";
        ctx.lineWidth = 2.5;
        ctx.lineCap = "round";
        ctx.beginPath();
        if (s.happy) {
          // content, upturned "^" eyes while being petted
          ctx.moveTo(ex - w + 1, ey + 2);
          ctx.quadraticCurveTo(ex, ey - 5, ex + w - 1, ey + 2);
        } else {
          ctx.moveTo(ex - w + 1, ey);
          ctx.lineTo(ex + w - 1, ey);
        }
        ctx.stroke();
      } else {
        fillPath(ctx, EYE, () => ctx.ellipse(ex, ey, w, 8.5, 0, 0, Math.PI * 2));
        fillPath(ctx, "#1f2a3d", () =>
          ctx.ellipse(ex + s.lookX * 0.2 + 1.5 * turn, ey + s.lookY * 0.2, Math.min(s.pupil, w - 1), 7, 0, 0, Math.PI * 2)
        );
        fillPath(ctx, "#eaf8ff", () => ctx.arc(ex + 2, ey - 2.5, 2, 0, Math.PI * 2));
      }
    });

    // nose + simple cat-mouth curve
    const mx = cx + 13 * turn;
    fillPath(ctx, NOSE, () => {
      ctx.moveTo(mx, headY + 10);
      ctx.lineTo(mx - 4, headY + 15);
      ctx.lineTo(mx + 4, headY + 15);
      ctx.closePath();
    });
    ctx.strokeStyle = "rgba(92, 84, 112, 0.6)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(mx, headY + 15);
    ctx.quadraticCurveTo(mx - 6, headY + 21, mx - 11 + 3 * turn, headY + 17);
    ctx.moveTo(mx, headY + 15);
    ctx.quadraticCurveTo(mx + 6, headY + 21, mx + 11, headY + 17);
    ctx.stroke();

    if (s.tongue > 0.05) {
      fillPath(ctx, "#e993b4", () => ctx.ellipse(mx + 1, headY + 19 + 4 * s.tongue, 4, 2 + 5 * s.tongue, 0, 0, Math.PI * 2));
    }

    // whiskers, both sides (the far ones shorter while turned)
    ctx.strokeStyle = "rgba(244, 236, 218, 0.8)";
    ctx.lineWidth = 1.2;
    [-1, 1].forEach((side) => {
      const len = side < 0 ? 22 - 10 * turn : 22 + 4 * turn;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(mx + side * 20, headY + 12 + i * 5);
        ctx.lineTo(mx + side * (20 + len), headY + 8 + i * 8);
        ctx.stroke();
      }
    });

    if (s.sleeping) {
      const bob = Math.sin(performance.now() / 480) * 3;
      ctx.fillStyle = "rgba(210, 220, 255, 0.8)";
      ctx.font = "700 16px 'Space Grotesk', sans-serif";
      ctx.fillText("z", cx + 34, headY - 34 + bob);
      ctx.font = "700 11px 'Space Grotesk', sans-serif";
      ctx.fillText("z", cx + 46, headY - 22 + bob * 0.7);
    }
  }

  // The welcome screen poses the same mascot on its back.

  // Sitting cat, facing you: the original round, big-eyed sitting cat.
  function drawFront(ctx, s, turn) {
    const cx = 110;

    // tail, lying out along the ground from behind the haunch; only the
    // tip lifts and curls now and then
    ctx.save();
    ctx.translate(136, 150);
    ctx.rotate(((s.tailAngle * 0.5 + s.tailSwing * 0.15) * Math.PI) / 180);
    drawTail(ctx, 48, -58, 13, 7.5, s.tailWave, s.tailTime, 15, 1.7, s.tipCurl, -s.tailSwing * 0.5);
    ctx.restore();

    // body, haunches + chest/shoulders as two stacked ellipses
    fillPath(ctx, FUR, () => ctx.ellipse(cx, 128, 50, 40, 0, 0, Math.PI * 2));
    fillPath(ctx, FUR, () => ctx.ellipse(cx, 94, 36, 34, 0, 0, Math.PI * 2));
    shade(ctx, 0.5, () => ctx.ellipse(cx, 150, 38, 16, 0, 0, Math.PI * 2));

    // front paws, together (the right one is drawn separately while it's
    // up for grooming)
    const headY = 56 + s.headBob;
    const groom = s.grooming ? groomPaw(cx, headY, s.groomT) : null;
    const pawPos = (ox) => ({ x: cx + ox, y: 166, rot: 0 });
    const paws = groom ? [-15] : [-15, 15];
    paws.forEach((ox) => {
      const p = pawPos(ox);
      fillPath(ctx, FUR, () => ctx.ellipse(p.x, p.y, 13, 15, p.rot, 0, Math.PI * 2));
    });
    ctx.globalAlpha = 0.5;
    paws.forEach((ox) => {
      const p = pawPos(ox);
      fillPath(ctx, ACCENT, () => ctx.ellipse(p.x, p.y + (p.rot ? 6 : 8), 8, 5, p.rot, 0, Math.PI * 2));
    });
    ctx.globalAlpha = 1;

    // collar
    ctx.strokeStyle = COLLAR;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(cx, 90, 26, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    fillPath(ctx, COLLAR, () => ctx.arc(cx, 114, 5, 0, Math.PI * 2));
    if (s.scarf) drawScarf(ctx, s, true);

    // head, which can bow (headTilt) and turn to look around (headLook)
    ctx.save();
    ctx.translate(cx, headY + 30);
    ctx.rotate(((s.headTilt || 0) * Math.PI) / 180);
    ctx.translate(-cx, -headY - 30);
    // the tongue darts out in time with the paw while licking
    const ph = groom ? groomPhase(s.groomT) : null;
    const tongue = ph && ph.name === "lick" ? Math.max(0, Math.sin(ph.k * Math.PI * 6 + 1.2)) : 0;
    drawHead(ctx, cx, headY, Object.assign({}, s, { tongue }), turn + (s.headLook || 0));
    ctx.restore();

    // the grooming paw, in front of the face
    if (groom) {
      // The same right front leg, lifting: it starts exactly as the resting
      // paw, then rises from where the leg leaves the body, bending at the
      // elbow, to the mouth and face, and comes back down to the same spot.
      const lift = Math.max(0, Math.min(1, (166 - groom.y) / 90));
      const base = [cx + 15, 150];
      const elbow = [
        (base[0] + groom.x) / 2 + 9 * lift,
        (base[1] + groom.y) / 2 + 4 * lift,
      ];
      const pw = 13 - 3 * lift;
      const ph = 15 - 4 * lift;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      [["#ddd5e6", 18, 1.5, lift], [FUR, 15, 0, 1]].forEach(([c, w, grow, alpha]) => {
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = c;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(base[0], base[1]);
        ctx.quadraticCurveTo(elbow[0], elbow[1], groom.x, groom.y);
        ctx.stroke();
        fillPath(ctx, c, () => ctx.ellipse(groom.x, groom.y, pw + grow, ph + grow, -0.3 * lift, 0, Math.PI * 2));
      });
      ctx.globalAlpha = 0.5;
      fillPath(ctx, ACCENT, () =>
        ctx.ellipse(groom.x - 3 * lift, groom.y + 8 * (1 - lift) - lift, 8 - 2.5 * lift, 5 - 1.5 * lift, -0.9 * lift, 0, Math.PI * 2)
      );
      ctx.globalAlpha = 1;
    }
  }

  // Grooming, as a cat does it: lift a paw to the mouth, lick it a few
  // times, wipe it up over the cheek and ear twice, put it back down.
  const GROOM_S = 3.8;
  function groomPhase(g) {
    if (g < 0.6) return { name: "up", k: g / 0.6 };
    if (g < 2.0) return { name: "lick", k: (g - 0.6) / 1.4 };
    if (g < 3.2) return { name: "wipe", k: (g - 2.0) / 1.2 };
    return { name: "down", k: Math.min(1, (g - 3.2) / 0.6) };
  }
  function groomPaw(cx, headY, g) {
    const ease = (k) => 0.5 - Math.cos(Math.PI * k) / 2;
    const rest = { x: cx + 15, y: 166 };
    const mouth = { x: cx + 16, y: headY + 38 };
    const ph = groomPhase(g);
    const mix = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
    if (ph.name === "up") return mix(rest, mouth, ease(ph.k));
    if (ph.name === "lick") return { x: mouth.x, y: mouth.y + Math.sin(ph.k * Math.PI * 6) * 3 };
    if (ph.name === "wipe") {
      const w = Math.sin(((ph.k * 2) % 1) * Math.PI); // two strokes up and back
      // brushes up the side of the face, over the cheek, not across the eye
      return { x: mouth.x + 20 * w, y: mouth.y - 22 * w };
    }
    return mix(mouth, rest, ease(ph.k));
  }

  // Standing cat, walking toward +x (s.dir flips it in draw()): the same
  // cat as the sitting one, round head, big eyes, collar and all, on a
  // plump body with short legs. Used for walking, crouching, the leap and
  // the stretch.
  const GROUND = 175; // paw centres when standing
  // How far the body stands above its resting height (legs stay short).
  const LEG_UP = 0;
  function sideLegs(s) {
    const r = (s.raise || 0) + LEG_UP;
    const amt = s.walkAmt || 0;
    const reach = s.reach || 0; // front legs stretched forward (the leap)
    const kick = s.kick || 0; // back legs pushed out behind (the leap)
    const tuck = s.tuck || 0; // all four pulled up under the body
    const fore = s.fore || 0; // front paws slid forward along the ground (stretch)
    // Diagonal gait: near back + far front step together, then the others.
    return [
      { x: 64, ph: Math.PI, near: false, back: true },
      { x: 134, ph: 0, near: false, back: false },
      { x: 78, ph: 0, near: true, back: true },
      { x: 148, ph: Math.PI, near: true, back: false },
    ].map((l) => {
      const a = (s.walkPhase || 0) + l.ph;
      const swing = Math.sin(a) * 10 * amt;
      const lift = Math.max(0, Math.cos(a)) * 6 * amt;
      const top = [l.x + swing * 0.2, 150 - r];
      const paw = l.back
        ? [l.x + swing - kick * 28 + tuck * 12, GROUND - lift - kick * 12 - tuck * 16]
        : [l.x + swing + reach * 28 + fore * 26 - tuck * 4, GROUND - lift - reach * 18 - tuck * 16];
      return { ...l, top, paw };
    });
  }

  function drawLeg(ctx, l) {
    const color = l.near ? FUR : FUR_FAR;
    const [x0, y0] = l.top;
    const [x1, y1] = l.paw;
    // a slight bend: the back leg's knee sits forward, the front leg's elbow back
    const bend = l.back ? 6 : -3;
    ctx.strokeStyle = color;
    ctx.lineCap = "round";
    // thick, chunky legs to match the plump body
    ctx.lineWidth = l.near ? 23 : 21;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo((x0 + x1) / 2 + bend, (y0 + y1) / 2, x1, y1 - 3);
    ctx.stroke();
    fillPath(ctx, color, () => ctx.ellipse(x1 + 2, y1, 13.5, 8, 0, 0, Math.PI * 2));
  }

  function drawSide(ctx, s, turn) {
    const r = (s.raise || 0) + LEG_UP;
    const legs = sideLegs(s);

    // tail, carried low behind, rippling, the tip lifting
    ctx.save();
    ctx.translate(45, 116 - r);
    ctx.rotate(((s.tailAngle + s.tailSwing * 0.35) * Math.PI) / 180);
    // (side view: a positive tipCurl lifts the tip; tailSwing is the tail's
    // own momentum, see render())
    // A relaxed cat's tail: it drops down from the rump, curves back, and
    // the tip sweeps up again at the end.
    drawTail(ctx, 122, 72 + s.tailCurl, 12, 6, s.tailWave, s.tailTime, 14, 2.2, -s.tipCurl, s.tailSwing);
    ctx.restore();

    // far legs, a shade darker, behind the body
    legs.filter((l) => !l.near).forEach((l) => drawLeg(ctx, l));

    // body: one smooth, plump outline, but shaped like a cat rather than a
    // tube: rounded hips, a gentle dip behind slightly raised shoulders, a
    // deep chest and a belly that tucks up a little toward the hind legs
    fillPath(ctx, FUR, () => {
      ctx.moveTo(39, 127 - r);
      ctx.bezierCurveTo(39, 105 - r, 54, 93 - r, 74, 93 - r);
      ctx.bezierCurveTo(92, 93 - r, 106, 96 - r, 120, 95 - r);
      ctx.bezierCurveTo(132, 94 - r, 142, 90 - r, 152, 90 - r);
      ctx.bezierCurveTo(168, 91 - r, 174, 106 - r, 173, 124 - r);
      ctx.bezierCurveTo(172, 144 - r, 162, 158 - r, 145, 160 - r);
      ctx.bezierCurveTo(128, 162 - r, 112, 158 - r, 98, 157 - r);
      ctx.bezierCurveTo(86, 156 - r, 76, 161 - r, 63, 161 - r);
      ctx.bezierCurveTo(47, 160 - r, 39, 147 - r, 39, 127 - r);
      ctx.closePath();
    });
    shade(ctx, 0.4, () => ctx.ellipse(128, 154 - r, 30, 6, 0, 0, Math.PI * 2)); // under the belly
    shade(ctx, 0.25, () => ctx.ellipse(72, 130 - r, 24, 22, 0, 0, Math.PI * 2)); // haunch

    // near legs, in front of the body
    legs.filter((l) => l.near).forEach((l) => drawLeg(ctx, l));

    // collar and bell, at the neck below the head
    ctx.strokeStyle = COLLAR;
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(150, 96 - r, 26, 0.2 * Math.PI, 0.75 * Math.PI);
    ctx.stroke();
    fillPath(ctx, COLLAR, () => ctx.arc(156, 124 - r, 5, 0, Math.PI * 2));
    if (s.scarf) drawScarf(ctx, s, false);

    drawHead(ctx, 158, 88 - r + s.headBob, s, turn);
  }

  // Shared outer transform (direction flip, squash/stretch, tilt, lift)
  // around whichever view is being drawn this frame. s.frontness goes
  // 1 (facing you) to 0 (side view): halfway the cat is drawn narrowest and
  // the views swap, with the head turning throughout, so it turns rather
  // than switching drawings in one frame.
  function draw(ctx, s) {
    ctx.clearRect(0, 0, W + PAD * 2, H + PAD * 2);
    ctx.save();
    ctx.translate(PAD, PAD);
    ctx.translate(W / 2, H / 2 + s.lift);
    ctx.rotate((s.tilt * Math.PI) / 180);
    const f = s.frontness;
    const turnSquash = 0.62 + 0.38 * Math.abs(2 * f - 1);
    ctx.scale(s.dir * s.squashX * turnSquash, s.squashY);
    ctx.translate(-W / 2, -H / 2 - s.lift);
    if (f >= 0.5) drawFront(ctx, s, 1 - f);
    else drawSide(ctx, s, 1 - f);
    ctx.restore();
  }


  // A knitted scarf round the neck. Facing you, the ends hang down in front;
  // from the side it hugs the neck behind the head and the ends trail back.
  function drawScarf(ctx, s, front) {
    const BAND = "#ff5610", DARK = "#c93f06", r = s.raise || 0;
    const end = (x0, y0, x1, y1, w) => { // one hanging end, with a stripe and a fringe
      const a = Math.atan2(y1 - y0, x1 - x0), len = Math.hypot(x1 - x0, y1 - y0);
      ctx.save(); ctx.translate(x0, y0); ctx.rotate(a);
      fillPath(ctx, BAND, () => ctx.rect(0, -w / 2, len, w));
      fillPath(ctx, DARK, () => ctx.rect(len - 9, -w / 2, 4, w));
      ctx.strokeStyle = BAND; ctx.lineWidth = 2; ctx.beginPath();
      for (let i = -1; i <= 1; i++) { ctx.moveTo(len, i * w * 0.34); ctx.lineTo(len + 5, i * w * 0.4); }
      ctx.stroke(); ctx.restore();
    };
    ctx.save(); ctx.lineCap = "round";
    if (front) {
      const sway = s.tailSwing * 0.1;
      end(121, 108, 118 + sway, 140, 13); end(125, 106, 133 + sway, 134, 13);
      ctx.strokeStyle = BAND; ctx.lineWidth = 17; ctx.beginPath(); ctx.ellipse(110, 88, 32, 20, 0, 0.06 * Math.PI, 0.94 * Math.PI); ctx.stroke();
      fillPath(ctx, DARK, () => ctx.ellipse(123, 107, 8, 9, 0.2, 0, Math.PI * 2));
    } else {
      const flap = Math.sin((s.walkPhase || 0) * 2) * 4 * (s.walkAmt || 0), back = 12 * (s.walkAmt || 0);
      end(121, 108 - r, 100 - back, 124 - r + flap, 12); end(122, 112 - r, 108 - back, 136 - r - flap, 12);
      ctx.strokeStyle = BAND; ctx.lineWidth = 16; ctx.beginPath(); ctx.arc(154, 88 - r, 38, 0.2 * Math.PI, 0.9 * Math.PI); ctx.stroke();
      fillPath(ctx, DARK, () => ctx.ellipse(120, 108 - r, 8, 9, 0.5, 0, Math.PI * 2));
    }
    ctx.restore();
  }

  // ---- behaviour, ported from the portfolio cat's init(): same poses, easing
  // and tail physics, but it lives on one strip, strolls behind the time, and doesn't leap.
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const KEYS = ["dir", "lookX", "lookY", "squashX", "squashY", "tilt", "lift", "headBob", "tailAngle", "tailCurl",
    "reach", "kick", "tuck", "fore", "pupil", "earTwitch", "raise", "walkAmt", "tailWave", "headLook", "headTilt", "tipCurl"];
  const RATE = { headLook: 2.2, headTilt: 6, tipCurl: 3, tailAngle: 4, lookX: 6, lookY: 6 };
  const TURN_S = 0.34, FEET = 183;

  // It can walk from min to max, but never stops inside gap, where the time is.
  window.createNotchCat = function ({ min, max, gap, still }) {
    let music = false, noteAt = 0, song = false, season_ = "winter", farRight = max, small = 0.165, restX = null;
    let x = (min + gap[0]) / 2, shownX = x, pose = "sit", dir = 1, scale = 0.165, k = 0;
    let blink = false, lookX = 0, lookY = 0, hovered = false, earTwitch = 0, tailFlick = 0, headLook = 0;
    let groomStart = 0, asleep = false, goal = null, speed = 0, snowUntil = 0, idle = true;
    let walkPhase = 0, velX = 0, tailSwing = 0, tailSwingV = 0, tailTime = 0, lastX = x, last = performance.now();
    let struck = null, hearts = [], lastHeart = 0, stroke = 0, strokeAt = 0, activityTimer, petTimer, gazeTimer, comeTimer, lastActivity;
    const cur = Object.fromEntries(KEYS.map((key) => [key, 0]));
    Object.assign(cur, { dir: 1, pupil: 1.8, squashX: 1, squashY: 1, frontness: 1 });
    const penned = () => restX !== null; // while being carried there is no room to walk
    const settled = () => pose === "sit" || pose === "sleep";
    const rest = () => {
      const spot = spotFor(x);
      if (Math.abs(spot - x) > 3) return walkTo(spot); // don't stop behind the time or the buttons
      pose = asleep ? "sleep" : "sit"; schedule();
    };
    const spotFor = (px) => { // nearest place it may stop
      px = clamp(px, min, max);
      if (!gap) return px;
      return px <= gap[0] || px >= gap[1] ? px : px < (gap[0] + gap[1]) / 2 ? gap[0] : gap[1];
    };

    function target(t) {
      const sit = pose === "sit", g = pose === "groom" ? groomPhase(clamp(t - groomStart, 0, GROOM_S)).name : "";
      return {
        dir, lookX, lookY, earTwitch, tailCurl: 0, reach: 0, kick: 0, tuck: 0, fore: pose === "stretch" ? 1 : 0,
        headLook: sit ? headLook + lookX * 0.08 : g ? 0.25 : 0,
        headTilt: sit && music ? Math.sin(t * 3.3) * 4 : g === "lick" ? 9 : g === "wipe" ? 15 : g === "up" ? 5 : pose === "sniff" ? 15 + Math.sin(t * 9) * 3 : 0,
        tipCurl: pose === "walk" ? -22 : pose === "sleep" ? -10 : tailFlick ? -150 : -30,
        squashX: 1,
        squashY: sit ? 1 + Math.sin(t * 1.4) * 0.012 : pose === "sleep" ? 1 + Math.sin(t * 0.9) * 0.02 : 1,
        pupil: hovered ? 3.6 : 1.8,
        tilt: sit ? lookX * 0.8 : pose === "shake" ? Math.sin(t * 38) * 7 : pose === "stretch" ? dir * 9 : 0,
        lift: pose === "sleep" ? 6 : pose === "pet" ? Math.sin(t * 3) * 2.2 : 0,
        raise: pose === "walk" ? 2 + Math.sin(walkPhase * 2) * 1.2 : 0,
        walkAmt: pose === "walk" ? 1 : 0,
        tailWave: pose === "pet" ? 8 : sit ? (hovered ? 9 : 6) : pose === "walk" ? 9 : 1.4,
        headBob: sit ? (music ? Math.sin(t * 6.6) * 2.6 : Math.sin(t * 1.3) * 0.4) : pose === "sleep" ? Math.sin(t * 0.8) : pose === "pet" ? Math.sin(t * 3) * 1.6 : 0,
        tailAngle: pose === "walk" ? Math.sin(walkPhase - 0.8) * 7
          : sit ? Math.sin(t * 0.7) * 3 : pose === "sleep" ? 20 : pose === "stretch" ? 55 : pose === "pet" ? 10 + Math.sin(t * 5) * 12 : 0,
      };
    }

    function update(now) {
      const dt = clamp((now - last) / 1000, 0, 0.05), t = now / 1000;
      last = now;
      if (pose === "walk" && goal) {
        if (cur.frontness < 0.05) { // turns to the side before it sets off
          const left = Math.abs(goal.x - x), brisk = 1 + 0.9 * (1 - k), pace = 55 * (scale * 220 / 90) * brisk; // quicker steps while small, or it takes ages to get anywhere
          // paws keep up with the ground
          speed += (Math.min(pace, left * 3 + 3) - speed) * (1 - Math.exp(-8 * dt));
          x += Math.min(left, speed * dt) * dir;
          walkPhase += dt * 9 * (1 + 0.5 * (1 - k));
          if (left < 1) { const done = goal.done; goal = null; speed = 0; done(); }
        }
      }
      const goalPose = target(t);
      for (const key of KEYS) cur[key] += (goalPose[key] - cur[key]) * (still ? 1 : 1 - Math.exp(-(RATE[key] || 11) * dt));
      const front = ["hit", "sit", "sleep", "groom", "pet", "shake", "sniff"].includes(pose) ? 1 : 0;
      cur.frontness += still ? front - cur.frontness : clamp(front - cur.frontness, -dt / TURN_S, dt / TURN_S);

      if (dt > 0) { // the tail lags, swings past and settles
        const nv = velX + (clamp((x - lastX) / dt, -600, 600) - velX) * (1 - Math.exp(-12 * dt));
        const pull = clamp(-clamp(((nv - velX) / dt) * dir, -1500, 1500) * 0.05, -38, 38);
        velX = nv;
        tailSwingV += ((pull - tailSwing) * 60 - tailSwingV * 7) * dt;
        tailSwing += tailSwingV * dt;
        tailTime += dt * (1 + Math.min(2, Math.abs(velX) / 35));
      }
      lastX = x;

      const groomT = pose === "groom" ? clamp(t - groomStart, 0, GROOM_S) : 0, step = pose === "groom" ? groomPhase(groomT).name : "";
      Object.assign(cur, {
        walkPhase, tailSwing, tailTime, groomT, grooming: pose === "groom", sleeping: pose === "sleep", happy: pose === "pet",
        blink: blink || (struck && now > struck.at && now < struck.at + 550) || pose === "shake" || pose === "sleep" || pose === "pet" || step === "lick" || step === "wipe",
        earFlat: pose === "shake" || pose === "hit",
      });
    }

    function draw(ctx, h, openness, season, t) {
      k = openness; season_ = season;
      scale = lerp(small, 0.34, k); shownX = restX === null ? x : lerp(restX, x, k); // small enough that the whole cat fits the top bar
      const ground = h - 1 - 3 * k;
      ctx.save();
      ctx.translate(shownX - 110 * scale, ground - FEET * scale);
      ctx.scale(scale, scale);
      const since = struck ? (performance.now() - struck.at) / 1000 : -1;
      if (since >= 0) { // squashed, shoved over or jumping, about its feet, then wobbling back
        const u = still ? 0.06 : since, fade = Math.exp(-4.5 * u);
        ctx.translate(W / 2, FEET);
        if (struck.kind === "bonk") { const a = fade * Math.cos(17 * u); ctx.scale(1 + 0.32 * a, 1 - 0.5 * a); }
        else if (struck.kind === "slipper") ctx.rotate(struck.from * -0.5 * fade * Math.cos(11 * u));
        else { ctx.translate(0, u < 0.45 ? -62 * Math.sin(Math.PI * u / 0.45) : 0); ctx.rotate(Math.sin(u * 46) * 0.09 * fade); }
        ctx.translate(-W / 2, -FEET);
      }
      ctx.translate(W / 2, H / 2 + cur.lift);
      ctx.rotate((cur.tilt * Math.PI) / 180);
      const f = cur.frontness;
      cur.scarf = season === "winter"; cur.phones = music;
      ctx.scale(cur.dir * cur.squashX * (0.62 + 0.38 * Math.abs(2 * f - 1)), cur.squashY);
      ctx.translate(-W / 2, -H / 2 - cur.lift);
      if (f >= 0.5) drawFront(ctx, cur, 1 - f); else drawSide(ctx, cur, 1 - f);
      dress(ctx, season, f, t);
      ctx.restore();

      if (season === "rain" && k > 0.05) { // there's only room for an umbrella when open
        const fit = scale / 0.34; // sized to the cat
        ctx.save(); ctx.globalAlpha = k; ctx.translate(shownX + 20 * fit * cur.dir, ground - 4 * fit); ctx.scale(fit, fit);
        ctx.strokeStyle = FUR; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-6 * cur.dir, -64); ctx.stroke();
        ctx.translate(-10 * cur.dir, -62); ctx.fillStyle = "#ff5610"; ctx.beginPath(); ctx.arc(0, 0, 30, Math.PI, 0);
        for (let i = 0; i < 3; i++) ctx.arc(20 - i * 20, 0, 10, 0, Math.PI, true);
        ctx.fill(); ctx.restore();
      }
      if (music && k > 0.5 && pose === "sit" && !still && t > noteAt) { // a note drifts up now and then
        noteAt = t + 1.6 + Math.random() * 1.8;
        hearts.push({ mark: Math.random() < 0.5 ? "\u266a" : "\u266b", color: "#d9ccff", x: shownX + 16 * cur.dir, dx: 14 * cur.dir, at: t });
      }
      hearts = hearts.filter((b) => t - b.at < 1.1);
      ctx.textAlign = "center";
      for (const b of hearts) {
          const a = (t - b.at) / 1.1; if (a < 0) continue;
        ctx.globalAlpha = 1 - a; ctx.fillStyle = b.color; ctx.font = `${lerp(8, 15, k)}px system-ui`;
        ctx.fillText(b.mark, b.x + b.dx * a, ground - FEET * scale * 0.7 - a * lerp(12, 34, k));
      }
      ctx.globalAlpha = 1; ctx.textAlign = "start";
    }

    // seasonal clothes, drawn in the art's own space so they follow the head
    function dress(ctx, season, f, t) {
      const front = f >= 0.5, turn = 1 - f, cx = front ? 110 : 158, cy = front ? 56 + cur.headBob : 88 - cur.raise + cur.headBob;
      ctx.save();
      if (front) { ctx.translate(cx, cy + 30); ctx.rotate((cur.headTilt * Math.PI) / 180); ctx.translate(-cx, -cy - 30); }
      if (performance.now() < snowUntil) {
        for (const [ox, oy, r] of [[-20, -26, 11], [-5, -33, 14], [13, -31, 12], [25, -23, 8]]) fillPath(ctx, "#ffffff", () => ctx.arc(cx + ox, cy + oy, r, 0, Math.PI * 2));
      }
      if (season === "autumn" && !music) { // the headphones are enough on one head
        ctx.translate(cx + 4, cy - 38); ctx.rotate(-0.3 + Math.sin(t) * 0.08);
        fillPath(ctx, "#e2711d", () => { ctx.moveTo(-19, 0); ctx.quadraticCurveTo(0, -17, 19, 0); ctx.quadraticCurveTo(0, 17, -19, 0); });
      } else if (season === "summer" && !cur.blink) {
        const e = cx + 11 * turn;
        ctx.fillStyle = "#1a0902"; ctx.fillRect(e - 29 + 6 * turn, cy - 11, 58 - 8 * turn, 5);
        for (const s of [-1, 1]) fillPath(ctx, "#1a0902", () => ctx.ellipse(e + s * 15, cy - 2, s < 0 ? 13 - 4 * turn : 13, 11, 0, 0, Math.PI * 2));
      } else if (season === "spring") {
        for (const [ox, c] of [[-25, "#ff8fb8"], [-8, "#ffd166"], [9, "#fff1f6"], [26, "#c9a0ff"]]) {
          const px = cx + ox + 5 * turn, py = cy - 31 + Math.abs(ox) * 0.3;
          for (let i = 0; i < 5; i++) fillPath(ctx, c, () => ctx.arc(px + Math.cos(i * 1.257) * 6, py + Math.sin(i * 1.257) * 6, 5.4, 0, Math.PI * 2));
          fillPath(ctx, "#e2711d", () => ctx.arc(px, py, 4, 0, Math.PI * 2));
        }
      }
      ctx.restore();
    }

    // ---- things it does
    function walkTo(to, done = rest) {
      if (Math.abs(to - x) < 3) return done();
      clearTimeout(activityTimer);
      dir = to > x ? 1 : -1; pose = "walk"; speed = 0; goal = { x: to, done };
    }
    function act(name) {
      clearTimeout(activityTimer);
      if (name === "walk") { // a stroll, turning back at the ends
        const far = 70 + Math.random() * 200, way = Math.random() < 0.5 ? -1 : 1;
        walkTo(spotFor(x + way * far < min || x + way * far > max ? x - way * far : x + way * far));
      } else if (name === "shake") { // shakes the rain off
        pose = "shake"; activityTimer = setTimeout(rest, 850);
        for (let i = 0; i < 9; i++) hearts.push({ mark: "\u2022", color: "#cfe9f8", x: shownX, dx: (Math.random() - 0.5) * 130 * (scale / 0.34), at: performance.now() / 1000 + Math.random() * 0.5 });
      } else if (name === "sniff") { pose = "sniff"; activityTimer = setTimeout(rest, 1500); } // noses at the snow, leaves or flowers

      else if (name === "stretch") { pose = "stretch"; activityTimer = setTimeout(rest, 1400); }
      else if (name === "groom") { pose = "groom"; groomStart = performance.now() / 1000; activityTimer = setTimeout(rest, GROOM_S * 1000); }
    }
    function schedule() {
      clearTimeout(activityTimer);
      if (still) return;
      activityTimer = setTimeout(() => {
        if (asleep || !idle || pose !== "sit" || hovered) return schedule();
        const treat = { rain: "shake", winter: "sniff", autumn: "sniff", spring: "sniff" }[season_];
        const options = ["walk", "walk", "stretch", "groom", ...(treat ? [treat, treat] : [])].filter((n) => n !== lastActivity && !(n === "walk" && penned()));
        act(lastActivity = options[Math.floor(Math.random() * options.length)]);
      }, k > 0.5 ? 1200 + Math.random() * 2000 : 1500 + Math.random() * 2500);
    }
    function pet() {
      if (still) return;
      goal = null; clearTimeout(activityTimer); pose = "pet";
      const now = performance.now();
      if (now - lastHeart > 320) { lastHeart = now; hearts.push({ mark: "\u2665", color: "#ff8fb8", x: shownX + (Math.random() - 0.5) * 60 * scale, dx: (Math.random() - 0.5) * 24, at: now / 1000 }); }
      clearTimeout(petTimer); petTimer = setTimeout(rest, 1100);
    }
    const over = (px, py, h) => Math.abs(px - shownX) < 62 * scale && py > h - FEET * scale;

    function pointer(px, py, h, moved) {
      if (still) return;
      const was = hovered; hovered = over(px, py, h);
      if (hovered) {
        clearTimeout(comeTimer);
        const now = performance.now();
        if (!was) setTimeout(() => { if (hovered && pose === "sit") { blink = true; setTimeout(() => (blink = false), 650); } }, 900); // slow blink
        if (now - strokeAt > 600) stroke = 0;
        strokeAt = now; stroke += moved;
        if (stroke > 90) { stroke = 0; pet(); }
      } else if (k > 0.5 && !asleep) { // rest the mouse somewhere and it comes over
        clearTimeout(comeTimer);
        comeTimer = setTimeout(() => {
          const side = px > x ? -1 : 1, spot = spotFor(px + side * 75 * scale);
          if (pose === "sit" && Math.abs(spot - x) > 40 * scale) walkTo(spot);
        }, 700);
      }
      look(px, py, h);
    }
    function look(px, py, h) {
      if (!settled()) return;
      const dx = px - x, dy = py - (h - 120 * scale), d = Math.hypot(dx, dy) || 1, reach = 1 - Math.exp(-d / 60);
      lookX = clamp((dx / d) * 3 * reach, -2.5, 2.5); lookY = clamp((dy / d) * 2 * reach, -1.6, 1.6);
      clearTimeout(gazeTimer); gazeTimer = setTimeout(() => (lookX = lookY = 0), 2500);
    }
    function leave() { hovered = false; stroke = 0; lookX = lookY = 0; clearTimeout(comeTimer); }
    function setAsleep(v) {
      asleep = v;
      if (settled() || pose === "groom" || pose === "stretch") { clearTimeout(activityTimer); rest(); }
    }

    // ---- snowballs
    function chase(ball, bat) { // trot over to a ball and give it a push
      if (still || asleep || penned() || pose !== "sit" || hovered) return false;
      const side = ball.x > x ? 1 : -1, reach = 70 * scale + ball.r;
      const push = () => {
        if (Math.abs(ball.x - x) > reach + 25 || ball.held) return rest(); // it got away
        dir = ball.x > x ? 1 : -1; pose = "stretch";
        setTimeout(() => bat(dir), 220);
        activityTimer = setTimeout(rest, 650);
      };
      if (Math.abs(ball.x - x) <= reach + 6) push(); else walkTo(clamp(ball.x - side * reach, min, max), push);
      return true;
    }
    function bonk() { // snow on the head, a startled blink
      snowUntil = performance.now() + 3500; earTwitch = 1; blink = true;
      setTimeout(() => { blink = false; earTwitch = 0; }, 420);
      if (pose === "walk" || pose === "groom" || pose === "stretch") { goal = null; clearTimeout(activityTimer); rest(); }
    }

    // A friend's hit: it stops what it's doing and looks up, and gets hit `after` ms later. "from" is the side it comes from.
    function hit(kind, after, from) {
      goal = null; hovered = false; for (const t of [activityTimer, petTimer, comeTimer, gazeTimer]) clearTimeout(t);
      struck = { kind, from, at: performance.now() + after }; pose = "hit"; lookX = 2 * from; lookY = -1.6;
      const mine = struck;
      setTimeout(() => { lookX = lookY = 0; }, after);
      activityTimer = setTimeout(() => { if (struck === mine) { struck = null; rest(); } }, after + 2200);
    }

    // The song sits on the right, so the cat keeps to the left while there is one.
    function setMusic(shown, playing) {
      music = playing; song = shown; max = shown && gap ? gap[0] : farRight;
      if (x > max + 3 && settled()) rest();
    }
    function layout(o) { // the notch changed shape
      ({ min, gap, small, restX } = o); farRight = o.max; goal = null;
      setMusic(song, music); x = lastX = spotFor(x);
      if (pose === "walk") rest();
    }

    // ---- small habits
    const every = (min, spread, fn) => setTimeout(() => { fn(); every(min, spread, fn); }, min + Math.random() * spread);
    if (!still) {
      every(2400, 2800, () => { if (!blink) { blink = true; setTimeout(() => (blink = false), 130); } });
      every(3000, 4000, () => { if (pose === "sit" && !hovered) { headLook = (Math.random() < 0.5 ? -1 : 1) * (0.45 + Math.random() * 0.35); setTimeout(() => (headLook = 0), 1600 + Math.random() * 1800); } });
      every(1600, 3000, () => {
        if (settled() && Math.random() < 0.35) { earTwitch = 1; setTimeout(() => (earTwitch = 0), 140); }
        else if (pose === "sit") { tailFlick = 1; setTimeout(() => (tailFlick = 0), 900 + Math.random() * 700); }
      });
    }
    schedule();
    return { update, draw, pointer, leave, pet, act, setAsleep, look, chase, bonk, hit, over, setMusic, layout, setIdle: (v) => (idle = v), press: (px, py, h) => over(px, py, h) && pet(), state: () => ({ x, pose, scale, snowy: performance.now() < snowUntil }) };
  };
})();
