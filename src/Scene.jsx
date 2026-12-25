import React, { useEffect, useRef } from "react";
import {
  PerspectiveCamera,
  Vector3,
  IcosahedronGeometry,
  Matrix4,
  Euler,
} from "three";
import gsap from "gsap";
import {
  GitBranch,
  GitPullRequest,
  CodeXml,
  GitCommitHorizontal,
} from "lucide-react";
import SiGithub from "@icons-pack/react-simple-icons/icons/SiGithub";
export default function Scene({ teams = [] }) {
  const ref = useRef();
  useEffect(() => {
    const canvas = ref.current,
      c = canvas.getContext("2d"),
      camera = new PerspectiveCamera(40, 1, 0.1, 100);
    camera.position.z = 5;
    camera.updateMatrixWorld();
    const geom = new IcosahedronGeometry(1, 6),
      positions = geom.attributes.position;
    const vertices = Array.from({ length: positions.count }, (_, i) =>
      new Vector3().fromBufferAttribute(positions, i),
    );
    const dots = Array.from({ length: 3900 }, (_, i) =>
      new Vector3().setFromSphericalCoords(
        1,
        Math.acos(1 - (2 * i) / 3900),
        i * 2.39996,
      ),
    );
    const stars = Array.from({ length: 230 }, () => [
      Math.random() * 700 - 350,
      Math.random() * 520 - 260,
      Math.random(),
    ]);
    const orbits = [-0.39, 0.45, -0.78].map((angle, i) =>
      Array.from({ length: 181 }, (_, j) =>
        new Vector3()
          .setFromCylindricalCoords(1.62 - i * 0.15, (j * Math.PI) / 90, 0)
          .applyEuler(new Euler(0.26 + i * 0.06, 0, angle, "ZXY")),
      ),
    );
    const nodes = (teams.length ? teams : Array(15).fill(null)).map((t, i) => ({
      t,
      v: new Vector3().setFromSphericalCoords(
        1.04,
        Math.acos(1 - (2 * (i + 0.5)) / (teams.length || 15)),
        i * 2.4,
      ),
    }));
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let pose = { x: 0, y: 0 },
      last = -100,
      frame,
      hit = [];
    function move(e) {
      const box = canvas.getBoundingClientRect(),
        x = (e.clientX - box.left) / box.width - 0.5,
        y = (e.clientY - box.top) / box.height - 0.5;
      if (!reduced)
        gsap.to(pose, {
          x: y * 0.6,
          y: x * 0.8,
          duration: 0.7,
          overwrite: true,
        });
      canvas.title =
        hit.find(([a, b]) => Math.hypot(a - x * 700, b - y * 520) < 18)?.[2] ||
        "";
    }
    function draw(ms) {
      if (!reduced) frame = requestAnimationFrame(draw);
      if (ms - last < (canvas.clientWidth < 400 ? 50 : 33)) return;
      last = ms;
      const t = ms / 1000;
      c.setTransform(2, 0, 0, 2, 700, 520);
      c.clearRect(-350, -260, 700, 520);
      const matrix = new Matrix4().multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse,
      );
      const spin = matrix
        .clone()
        .multiply(
          new Matrix4().makeRotationFromEuler(
            new Euler(0.24 + pose.x, t * 0.072 + pose.y, 0.22),
          ),
        );
      const project = (v, m = spin) => {
        const p = v.clone().applyMatrix4(m);
        return [p.x * 305, -p.y * 305, p.z];
      };
      function dot(x, y, r, color, glow = 0) {
        c.shadowBlur = glow;
        c.shadowColor = color;
        c.fillStyle = color;
        c.beginPath();
        c.arc(x, y, r, 0, 7);
        c.fill();
        c.shadowBlur = 0;
      }
      for (const [x, y, k] of stars)
        dot(x, y + 5 * Math.sin(k * 60 + t), k * 1.25, "#87acff99");
      const grad = c.createLinearGradient(-170, -90, 160, 130);
      grad.addColorStop(0, "#55eaff");
      grad.addColorStop(0.45, "#377bff");
      grad.addColorStop(1, "#ac64ff");
      c.strokeStyle = grad;
      c.lineWidth = 1.2;
      c.shadowColor = "#297bff";
      c.shadowBlur = 18;
      c.beginPath();
      c.arc(0, 0, 171, 0, 7);
      c.stroke();
      c.shadowBlur = 0;
      c.globalAlpha = 0.19;
      c.lineWidth = 0.65;
      c.beginPath();
      vertices.forEach((v, i) => {
        const [x, y] = project(v);
        if (i % 3) c.lineTo(x, y);
        else c.moveTo(x, y);
        if (i % 3 === 2) c.closePath();
      });
      c.stroke();
      c.fillStyle = grad;
      for (const v of dots) {
        const [x, y, z] = project(v);
        c.globalAlpha = z < 0.961 ? 0.85 : 0.22;
        c.fillRect(x, y, 1.8, 1.8);
      }
      for (const [i, path] of orbits.entries()) {
        c.globalAlpha = 0.72;
        c.lineWidth = 1.15;
        c.beginPath();
        path.forEach((v) => {
          const [x, y] = project(v, matrix);
          c.lineTo(x, y);
        });
        c.stroke();
        const [x, y] = project(
          path[Math.floor((t * 10 + i * 61 + 27) % 180)],
          matrix,
        );
        dot(x, y, 4, i === 1 ? "#cf9aff" : "#64edff", 18);
      }
      c.globalAlpha = 0.65;
      hit = [];
      c.lineWidth = 1.3;
      c.shadowColor = "#52bcff";
      c.shadowBlur = 10;
      c.beginPath();
      nodes.forEach(({ v }, i) => {
        const [x, y] = project(v),
          [a, b] = project(nodes[(i + 1) % nodes.length].v);
        c.moveTo(x, y);
        c.lineTo(a, b);
        if (i % 2 === 0) c.lineTo(0, 0);
      });
      c.stroke();
      c.shadowBlur = 0;
      c.globalAlpha = 1;
      nodes.forEach(({ v, t: team }, i) => {
        const [x, y] = project(v),
          r = team
            ? 4 + Math.min(9, Math.log1p(team.cache?.stats.commits || 0))
            : 4;
        dot(x, y, r + 2, i % 3 ? "#428eff" : "#a06eff", 26);
        dot(x, y, r - 1, "white", 9);
        if (team)
          hit.push([
            x,
            y,
            team.team_name +
              " · " +
              (team.cache?.stats.commits ?? "—") +
              " commits",
          ]);
      });
    }
    draw(0);
    canvas.onpointermove = move;
    return () => {
      cancelAnimationFrame(frame);
      gsap.killTweensOf(pose);
      geom.dispose();
    };
  }, [teams]);
  return (
    <div className="scene">
      <canvas ref={ref} width="1400" height="1040" />
      <span className="hub">
        <SiGithub size={58} />
      </span>
      {[GitBranch, GitPullRequest, CodeXml, GitCommitHorizontal].map(
        (Icon, i) => (
          <span key={i} className={"sat s" + i}>
            <Icon size={25} />
          </span>
        ),
      )}
    </div>
  );
}
