// Render only while entering or responding to the pointer. Keep a static
// frame between interactions, with no animation timer running in the background.
import gsap from "gsap";

export function canvasMotion(canvas, width, height, draw, pointer) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const pose = { x: 0, y: 0, reveal: reduced.matches ? 1 : 0 };
  let visible = false,
    frame = 0,
    scale = 1;
  const active = () => visible && !document.hidden;
  function paint() {
    frame = 0;
    if (active()) draw(pose, scale);
  }
  function schedule() {
    if (!frame && active()) frame = requestAnimationFrame(paint);
  }
  function resize() {
    const w = Math.max(
      1,
      Math.min(
        width * 1.5,
        Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 2)),
      ),
    );
    if (canvas.width !== w) {
      canvas.width = w;
      canvas.height = Math.round((w * height) / width);
    }
    scale = w / width;
    schedule();
  }
  function update() {
    if (!active() || reduced.matches) {
      gsap.killTweensOf(pose);
      pose.reveal = 1;
    } else if (pose.reveal < 1) {
      gsap.to(pose, {
        reveal: 1,
        duration: 0.95,
        ease: "power3.out",
        onUpdate: schedule,
      });
    }
    schedule();
  }
  function move(e) {
    if (!active() || e.pointerType === "touch") return;
    const box = canvas.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width - 0.5,
      y = (e.clientY - box.top) / box.height - 0.5;
    pointer?.(x, y);
    if (!reduced.matches)
      gsap.to(pose, {
        x,
        y,
        duration: 0.36,
        overwrite: "auto",
        ease: "power2.out",
        onUpdate: schedule,
      });
  }
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  });
  const size = new ResizeObserver(resize);
  resize();
  observer.observe(canvas);
  size.observe(canvas);
  canvas.addEventListener("pointermove", move);
  document.addEventListener("visibilitychange", update);
  reduced.addEventListener("change", update);
  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    size.disconnect();
    gsap.killTweensOf(pose);
    canvas.removeEventListener("pointermove", move);
    document.removeEventListener("visibilitychange", update);
    reduced.removeEventListener("change", update);
  };
}
