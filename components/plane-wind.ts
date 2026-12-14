// The path moves the whole plane. Wind turns the paper about its own creases,
// independently of the path, so reversing a scroll doesn't reset the wings.
export function createPlaneWind(plane: HTMLElement, wake: () => void) {
  const frame = plane.querySelector<HTMLElement>("[data-airframe]")!;
  const wings = Array.from(frame.querySelectorAll<HTMLElement>("[data-wing]"), wing => {
    const tip = wing.lastElementChild as HTMLElement;
    const sheen = tip.firstElementChild as HTMLElement;
    return { wing, tip, sheen };
  });
  const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
  let centerX = 0;
  let centerY = 0;
  let radius = 1;
  let bank = 0;
  let pointerX = Infinity;
  let pointerY = Infinity;
  let previousY = window.scrollY;
  let scroll = previousY;
  let lastTime = 0;
  let active = false;
  let wind = 0;
  let hover = 0;
  let steer = 0;
  let lift = 0;
  let twist = 0;
  let speed = 0;

  function tick(now: number, scrollY: number) {
    scroll = scrollY;
    if (!active) return false;
    const dt = Math.min(1 / 30, Math.max(1 / 120, (now - lastTime) / 1000));
    lastTime = now;
    const dx = (pointerX - centerX) / radius;
    const dy = (pointerY - centerY + scroll) / radius;
    const near = Math.max(0, Math.min(1, 1.65 - Math.hypot(dx, dy)));
    const flow = Math.max(-1, Math.min(1, (scroll - previousY) / (dt * 1450)));
    previousY = scroll;

    const blend = 1 - Math.exp(-12 * dt);
    wind += (flow - wind) * blend;
    hover += (near - hover) * blend;
    steer += ((near ? dx * near : 0) - steer) * blend;
    lift += ((near ? dy * near : 0) - lift) * blend;

    // A damped roll carries momentum through quick changes of direction.
    const gust = Math.min(1, Math.abs(wind) + hover);
    const time = now / 1000;
    const target = 18 * wind + 21 * hover + 46 * steer + 10 * gust * Math.sin(5 * time);
    speed += ((target - twist) * 100 - speed * 10) * dt;
    twist += speed * dt;
    const roll = Math.min(76, 25 + bank + twist);
    const pitch = 21 + lift * 24 - wind * 9;
    frame.style.transform = `translateY(${-7 * hover}%) rotateZ(${-34 + 10 * steer}deg) rotateY(${pitch}deg) rotateX(${roll}deg)`;

    // The free edge responds a little later than the main fold. Offset the
    // two sides so a gust travels across the sheet instead of flapping it.
    wings.forEach(({ wing, tip, sheen }, i) => {
      const ripple = 9 * time - i * 1.25;
      const bend = 6 + gust * (8 + 8 * Math.sin(ripple)) + (i ? -1 : 1) * twist * .16;
      const curl = 5 + gust * (8 + 12 * Math.sin(ripple - .8));
      wing.style.transform = `rotateX(${-bend}deg)`;
      tip.style.transform = `rotateZ(15.69deg) rotateX(${-curl}deg) rotateZ(-15.69deg)`;
      sheen.style.opacity = String(Math.max(0, (curl - 5) / 38));
    });

    active = near > 0 || gust > .002 || Math.abs(twist) + Math.abs(speed) > .05;
    return active;
  }

  const move = (event: PointerEvent) => {
    if (!fine.matches || event.pointerType !== "mouse") return;
    pointerX = event.clientX;
    pointerY = event.clientY;
    if (Math.abs(centerY - scroll - pointerY) < radius * 2 && Math.abs(centerX - pointerX) < radius * 2) {
      active = true;
      wake();
    }
  };

  const leave = () => { pointerX = pointerY = Infinity; };
  window.addEventListener("pointermove", move, { passive: true });
  document.addEventListener("pointerleave", leave);
  window.addEventListener("blur", leave);

  return {
    tick,
    position(x: number, y: number, width: number, angle: number) {
      centerX = x;
      centerY = y;
      radius = width * .75;
      bank = angle;
      active = true;
    },
    destroy() {
      window.removeEventListener("pointermove", move);
      document.removeEventListener("pointerleave", leave);
      window.removeEventListener("blur", leave);
      frame.style.removeProperty("transform");
      for (const { wing, tip, sheen } of wings) {
        wing.style.removeProperty("transform");
        tip.style.removeProperty("transform");
        sheen.style.removeProperty("opacity");
      }
    },
  };
}
