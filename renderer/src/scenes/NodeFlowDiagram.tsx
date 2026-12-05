import React, { useMemo } from "react";
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { evolvePath } from "@remotion/paths";
import type { NodeFlowDiagramScene } from "../types/storyboard";
import { COLORS, FONTS, hexToRgba } from "../theme";

interface NodeFlowDiagramProps {
  scene: NodeFlowDiagramScene;
}

interface Point {
  x: number;
  y: number;
}

function cubicBezierPoint(p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point {
  const u = 1 - t;
  return {
    x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
    y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
  };
}

export const NodeFlowDiagram: React.FC<NodeFlowDiagramProps> = ({ scene }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;

  const canvasW = isPortrait ? 920 : 1520;
  const canvasH = isPortrait ? 920 : 540;
  const nodeW = isPortrait ? 440 : 320;
  const nodeH = isPortrait ? 156 : 156;

  const nodePositions = useMemo(() => {
    const n = scene.nodes.length;
    const map = new Map<string, Point>();
    if (n === 0) return map;

    if (isPortrait) {
      const marginY = 100;
      const usableH = canvasH - marginY * 2;
      scene.nodes.forEach((node, idx) => {
        const y = n === 1 ? canvasH / 2 : marginY + (idx / (n - 1)) * usableH;
        const xOffset = n >= 3 ? (idx % 2 === 0 ? -95 : 95) : 0;
        map.set(node.id, { x: canvasW / 2 + xOffset, y });
      });
    } else {
      const marginX = 190;
      const usableW = canvasW - marginX * 2;
      scene.nodes.forEach((node, idx) => {
        const x = n === 1 ? canvasW / 2 : marginX + (idx / (n - 1)) * usableW;
        const yOffset = n >= 3 ? (idx % 2 === 0 ? -55 : 55) : 0;
        map.set(node.id, { x, y: canvasH / 2 + yOffset });
      });
    }
    return map;
  }, [scene.nodes, isPortrait, canvasW, canvasH]);

  const edgeProgress = interpolate(frame, [8, 40], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill
      style={{
        paddingTop: isPortrait ? 180 : 72,
        paddingBottom: isPortrait ? 320 : 120,
        paddingLeft: isPortrait ? 48 : 110,
        paddingRight: isPortrait ? 48 : 110,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        gap: 28,
      }}
    >
      <div>
        <div
          style={{
            fontFamily: FONTS.mono,
            fontWeight: 700,
            fontSize: 18,
            color: scene.accent_color,
            letterSpacing: "0.1em",
            textTransform: "uppercase",
            marginBottom: 8,
          }}
        >
          SYSTEM FLOW
        </div>
        <h2
          style={{
            fontFamily: FONTS.sans,
            fontWeight: 800,
            fontSize: isPortrait ? 48 : 50,
            lineHeight: 1.12,
            color: COLORS.textPrimary,
            margin: 0,
            letterSpacing: "-0.02em",
          }}
        >
          {scene.title}
        </h2>
        {scene.subtitle && (
          <p
            style={{
              fontFamily: FONTS.sans,
              fontWeight: 500,
              fontSize: isPortrait ? 25 : 23,
              color: COLORS.textSecondary,
              margin: "8px 0 0",
            }}
          >
            {scene.subtitle}
          </p>
        )}
      </div>

      <div
        style={{
          borderRadius: 24,
          backgroundColor: "#13161F",
          border: `1.5px solid ${hexToRgba(scene.accent_color, 0.35)}`,
          boxShadow: "0 24px 64px rgba(0,0,0,0.72)",
          position: "relative",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
          padding: 16,
          willChange: "transform, opacity",
          transform: "translateZ(0)",
        }}
      >
        <div style={{ position: "relative", width: canvasW, height: canvasH }}>
          <svg
            width={canvasW}
            height={canvasH}
            viewBox={`0 0 ${canvasW} ${canvasH}`}
            style={{ position: "absolute", inset: 0, overflow: "visible" }}
          >
            {scene.edges.map((edge, idx) => {
              const fromPt = nodePositions.get(edge.from);
              const toPt = nodePositions.get(edge.to);
              if (!fromPt || !toPt) return null;

              const color = edge.is_negative ? COLORS.crimson : scene.accent_color;
              const dx = toPt.x - fromPt.x;
              const dy = toPt.y - fromPt.y;
              const verticalFlow = isPortrait || Math.abs(dx) < nodeW * 0.6;

              let start: Point;
              let end: Point;
              let c1: Point;
              let c2: Point;

              if (verticalFlow) {
                const down = dy >= 0;
                start = { x: fromPt.x, y: fromPt.y + (down ? nodeH / 2 : -nodeH / 2) };
                end = { x: toPt.x, y: toPt.y + (down ? -nodeH / 2 : nodeH / 2) };
                const ctrlY = Math.max(60, Math.abs(end.y - start.y) * 0.45);
                c1 = { x: start.x, y: start.y + (down ? ctrlY : -ctrlY) };
                c2 = { x: end.x, y: end.y + (down ? -ctrlY : ctrlY) };
              } else {
                const right = dx >= 0;
                start = { x: fromPt.x + (right ? nodeW / 2 : -nodeW / 2), y: fromPt.y };
                end = { x: toPt.x + (right ? -nodeW / 2 : nodeW / 2), y: toPt.y };
                const ctrlX = Math.max(70, Math.abs(end.x - start.x) * 0.45);
                c1 = { x: start.x + (right ? ctrlX : -ctrlX), y: start.y };
                c2 = { x: end.x + (right ? -ctrlX : ctrlX), y: end.y };
              }

              const d = `M ${start.x} ${start.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${end.x} ${end.y}`;
              const evolved = evolvePath(edgeProgress, d);
              const pulseT = ((frame * 0.03 + idx * 0.35) % 1 + 1) % 1;
              const pulsePt = cubicBezierPoint(start, c1, c2, end, pulseT);
              const midPt = cubicBezierPoint(start, c1, c2, end, 0.5);
              const pillW = Math.max(140, edge.flow_label.length * 12 + 34);

              return (
                <g key={`edge-${idx}`}>
                  <path d={d} fill="none" stroke={hexToRgba(color, 0.2)} strokeWidth={8} />
                  <path
                    d={d}
                    fill="none"
                    stroke={color}
                    strokeWidth={3.5}
                    strokeLinecap="round"
                    strokeDasharray={evolved.strokeDasharray}
                    strokeDashoffset={evolved.strokeDashoffset}
                  />
                  {edgeProgress > 0.3 && (
                    <circle cx={pulsePt.x} cy={pulsePt.y} r={8} fill="#FFFFFF" stroke={color} strokeWidth={3} />
                  )}
                  <g
                    transform={`translate(${midPt.x}, ${midPt.y})`}
                    opacity={interpolate(edgeProgress, [0.4, 1], [0, 1], {
                      extrapolateLeft: "clamp",
                      extrapolateRight: "clamp",
                    })}
                  >
                    <rect
                      x={-pillW / 2}
                      y={-19}
                      width={pillW}
                      height={38}
                      rx={19}
                      fill="#0D1017"
                      stroke={color}
                      strokeWidth={1.5}
                    />
                    <text
                      x={0}
                      y={6}
                      textAnchor="middle"
                      fill={color}
                      fontFamily={FONTS.mono}
                      fontSize={17}
                      fontWeight={700}
                    >
                      {edge.flow_label}
                    </text>
                  </g>
                </g>
              );
            })}
          </svg>

          {scene.nodes.map((node, idx) => {
            const pos = nodePositions.get(node.id);
            if (!pos) return null;
            const pop = spring({
              fps,
              frame: Math.max(0, frame - idx * 5),
              config: { damping: 15, stiffness: 160, mass: 0.7 },
            });
            return (
              <div
                key={node.id}
                style={{
                  position: "absolute",
                  left: pos.x - nodeW / 2,
                  top: pos.y - nodeH / 2,
                  width: nodeW,
                  height: nodeH,
                  borderRadius: 18,
                  backgroundColor: "#171C28",
                  border: `1.5px solid ${hexToRgba(scene.accent_color, 0.45)}`,
                  padding: "20px 24px",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  transform: `scale(${interpolate(pop, [0, 1], [0.88, 1])}) translateZ(0)`,
                  opacity: interpolate(pop, [0, 1], [0, 1]),
                }}
              >
                <div
                  style={{
                    fontFamily: FONTS.sans,
                    fontWeight: 700,
                    fontSize: isPortrait ? 28 : 24,
                    color: COLORS.textPrimary,
                    lineHeight: 1.2,
                  }}
                >
                  {node.label}
                </div>
                <div
                  style={{
                    fontFamily: FONTS.mono,
                    fontWeight: 700,
                    fontSize: isPortrait ? 30 : 28,
                    color: scene.accent_color,
                  }}
                >
                  {node.metric}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};
