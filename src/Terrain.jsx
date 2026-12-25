import React, { useEffect, useRef } from "react";
import { Vector3, OrthographicCamera, Matrix4 } from "three";
import { canvasMotion } from "./canvasMotion";
export default function Terrain() {
  const ref = useRef();
  useEffect(() => {
    const canvas = ref.current,
      c = canvas.getContext("2d");
    const camera = new OrthographicCamera(-5, 5, 2.5, -2.5, 0.1, 100);
    const matrix = new Matrix4(),
      v = new Vector3();
    const rows = canvas.clientWidth < 460 ? 48 : 70,
      columns = 120;
    const heights = new Float32Array((rows + 1) * (columns + 1));
    const ridge = (a, b) => Math.exp(-a * a - b * b);
    for (let j = 0; j <= rows; j++) {
      const z = (j * 8.6) / rows - 4.3;
      for (let i = 0; i <= columns; i++) {
        const x = (i * 13) / columns - 6.5;
        const height =
          2.6 * ridge((x + 1.4) / 1.6, (z + 0.55) / 1.5) +
          1.68 * ridge((x - 1.92) / 1.6, (z - 0.5) / 1.3) +
          1.25 * ridge((x + 4) / 1.55, (z - 1.6) / 1.45);
        const wave =
          0.17 * Math.sin(2 * x + z) +
          0.12 * Math.cos(3 * z - x) +
          0.05 * Math.sin(5 * x + 4 * z);
        heights[j * (columns + 1) + i] = height * (1 + wave * 0.38) + wave;
      }
    }
    function draw(pose, scale) {
      c.setTransform(scale, 0, 0, scale, 0, 0);
      c.clearRect(0, 0, 900, 450);
      camera.position.set(pose.x * 2, 4 + pose.y * 1.3, 10);
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();
      matrix.multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse,
      );
      c.fillStyle = "#ff5026";
      c.beginPath();
      c.arc(
        578 + pose.x * 26,
        166 + pose.y * 26,
        127 * pose.reveal,
        0,
        Math.PI * 2,
      );
      c.fill();
      for (let j = 0; j <= rows; j++) {
        const z = (j * 8.6) / rows - 4.3;
        c.beginPath();
        for (let i = 0; i <= columns; i++) {
          v.set(
            (i * 13) / columns - 6.5,
            -1.02 + heights[j * (columns + 1) + i] * pose.reveal,
            z,
          ).applyMatrix4(matrix);
          c.lineTo(450 + 450 * v.x, 225 - 225 * v.y);
        }
        c.strokeStyle = "#163831";
        c.lineWidth = 0.95;
        c.stroke();
        c.lineTo(990, 520);
        c.lineTo(-90, 520);
        c.closePath();
        c.fillStyle = "#f4f1e7";
        c.fill();
      }
    }
    return canvasMotion(canvas, 900, 450, draw);
  }, []);
  return (
    <div className="terrain">
      <canvas ref={ref} width="1800" height="900" aria-hidden="true" />
      <span>+ </span>
      <span>+</span>
    </div>
  );
}
