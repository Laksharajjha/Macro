import React, { useMemo } from "react";
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { evolvePath } from "@remotion/paths";
import type { LineChartScene as LineChartSceneType } from "../types/storyboard";
import { CARD_STYLE, COLORS, FONTS, hexToRgba } from "../theme";

interface LineChartSceneProps {
  scene: LineChartSceneType;
}

const CHART_WIDTH = 1480;
const CHART_HEIGHT = 560;
const PAD = { top: 64, right: 90, bottom: 72, left: 105 };

export const LineChartScene: React.FC<LineChartSceneProps> = ({ scene }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const drawDuration = Math.max(30, Math.round(scene.duration_frames * 0.48));
  const drawProgress = interpolate(frame, [8, 8 + drawDuration], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const { coords, linePath, areaPath, yTicks, minVal, maxVal } = useMemo(() => {
    const pts = scene.data_points;
    const values = pts.map((p) => p.value);
    const rawMin = Math.min(...values);
    const rawMax = Math.max(...values);
    const span = rawMax - rawMin || 1;
    const minV = rawMin - span * 0.14;
    const maxV = rawMax + span * 0.18;

    const plotW = CHART_WIDTH - PAD.left - PAD.right;
    const plotH = CHART_HEIGHT - PAD.top - PAD.bottom;

    const mapped = pts.map((pt, i) => {
      const x =
        pts.length === 1
          ? PAD.left + plotW / 2
          : PAD.left + (i / (pts.length - 1)) * plotW;
      const y = PAD.top + ((maxV - pt.value) / (maxV - minV)) * plotH;
      return { x, y, ...pt, index: i };
    });

    const dLine = mapped
      .map((p, idx) => `${idx === 0 ? "M" : "L"} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
      .join(" ");

    const baselineY = PAD.top + plotH;
    const dArea =
      mapped.length > 0
        ? `${dLine} L ${mapped[mapped.length - 1].x.toFixed(2)} ${baselineY} L ${mapped[0].x.toFixed(2)} ${baselineY} Z`
        : "";

    const ticks = Array.from({ length: 5 }, (_, idx) => {
      const ratio = idx / 4;
      const val = maxV - ratio * (maxV - minV);
      const y = PAD.top + ratio * plotH;
      return { val, y };
    });

    return {
      coords: mapped,
      linePath: dLine,
      areaPath: dArea,
      yTicks: ticks,
      minVal: minV,
      maxVal: maxV,
    };
  }, [scene.data_points]);

  const evolved = useMemo(
    () => (linePath ? evolvePath(drawProgress, linePath) : { strokeDasharray: "0", strokeDashoffset: 0 }),
    [drawProgress, linePath]
  );

  // Virtual 2D camera zoom onto camera_zoom_target_index mid-scene
  const zoomTarget =
    scene.camera_zoom_target_index !== null &&
    scene.camera_zoom_target_index !== undefined
      ? coords[scene.camera_zoom_target_index]
      : null;

  const zoomStartFrame = Math.round(scene.duration_frames * 0.45);
  const zoomProgress = zoomTarget
    ? spring({
        fps,
        frame: Math.max(0, frame - zoomStartFrame),
        config: { damping: 20, stiffness: 65, mass: 1.1 },
      })
    : 0;

  const cameraScale = interpolate(zoomProgress, [0, 1], [1, 1.28], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const targetDx = zoomTarget ? zoomTarget.x - CHART_WIDTH / 2 : 0;
  const targetDy = zoomTarget ? zoomTarget.y - CHART_HEIGHT / 2 : 0;
  const cameraTx = interpolate(zoomProgress, [0, 1], [0, -targetDx * 0.38], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const cameraTy = interpolate(zoomProgress, [0, 1], [0, -targetDy * 0.38], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const revealWidth =
    coords.length > 1
      ? PAD.left + drawProgress * (CHART_WIDTH - PAD.left - PAD.right)
      : CHART_WIDTH;

  const headerOpacity = interpolate(frame, [0, 15], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill
      style={{
        padding: "68px 110px 130px",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
      }}
    >
      {/* Header */}
      <div style={{ opacity: headerOpacity }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div>
            <h2
              style={{
                fontFamily: FONTS.sans,
                fontWeight: 800,
                fontSize: 48,
                color: COLORS.textPrimary,
                margin: 0,
                letterSpacing: "-0.02em",
              }}
            >
              {scene.title}
            </h2>
            <p
              style={{
                fontFamily: FONTS.sans,
                fontWeight: 500,
                fontSize: 24,
                color: COLORS.textSecondary,
                margin: "8px 0 0",
              }}
            >
              {scene.subtitle}
            </p>
          </div>

          <div
            style={{
              padding: "10px 20px",
              borderRadius: 12,
              backgroundColor: hexToRgba(scene.accent_color, 0.12),
              border: `1px solid ${hexToRgba(scene.accent_color, 0.35)}`,
              fontFamily: FONTS.mono,
              fontWeight: 700,
              fontSize: 20,
              color: scene.accent_color,
            }}
          >
            UNIT: {scene.y_unit || "VALUE"}
          </div>
        </div>
      </div>

      {/* Chart Card with Virtual 2D Camera */}
      <div
        style={{
          ...CARD_STYLE,
          padding: "28px 32px",
          overflow: "hidden",
          position: "relative",
          flex: 1,
          marginTop: 28,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            width: CHART_WIDTH,
            height: CHART_HEIGHT,
            transformOrigin: "center center",
            transform: `scale(${cameraScale}) translate(${cameraTx}px, ${cameraTy}px)`,
          }}
        >
          <svg
            width={CHART_WIDTH}
            height={CHART_HEIGHT}
            viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
            style={{ overflow: "visible" }}
          >
            <defs>
              <linearGradient id="chart-area-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={scene.accent_color} stopOpacity={0.34} />
                <stop offset="100%" stopColor={scene.accent_color} stopOpacity={0.0} />
              </linearGradient>
              <clipPath id="area-reveal-clip">
                <rect x={0} y={0} width={revealWidth} height={CHART_HEIGHT} />
              </clipPath>
              <filter id="line-glow" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Horizontal grid lines & Y-axis labels */}
            {yTicks.map((tick, idx) => (
              <g key={idx}>
                <line
                  x1={PAD.left}
                  y1={tick.y}
                  x2={CHART_WIDTH - PAD.right}
                  y2={tick.y}
                  stroke="rgba(255,255,255,0.07)"
                  strokeDasharray="4 6"
                  strokeWidth={1}
                />
                <text
                  x={PAD.left - 18}
                  y={tick.y + 6}
                  textAnchor="end"
                  fill={COLORS.textMuted}
                  fontFamily={FONTS.mono}
                  fontSize={18}
                  fontWeight={500}
                >
                  {Math.abs(maxVal - minVal) >= 10
                    ? Math.round(tick.val)
                    : tick.val.toFixed(1)}
                  {scene.y_unit}
                </text>
              </g>
            ))}

            {/* X-axis date labels */}
            {coords.map((pt) => (
              <text
                key={`x-${pt.index}`}
                x={pt.x}
                y={CHART_HEIGHT - 22}
                textAnchor="middle"
                fill={
                  pt.index === scene.highlight_index
                    ? COLORS.textPrimary
                    : COLORS.textMuted
                }
                fontFamily={FONTS.mono}
                fontSize={18}
                fontWeight={pt.index === scene.highlight_index ? 700 : 500}
              >
                {pt.date}
              </text>
            ))}

            {/* Area fill under curve */}
            {areaPath && (
              <path
                d={areaPath}
                fill="url(#chart-area-grad)"
                clipPath="url(#area-reveal-clip)"
              />
            )}

            {/* Main animated line */}
            {linePath && (
              <path
                d={linePath}
                fill="none"
                stroke={scene.accent_color}
                strokeWidth={5}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={evolved.strokeDasharray}
                strokeDashoffset={evolved.strokeDashoffset}
                filter="url(#line-glow)"
              />
            )}

            {/* Data point markers & spring-animated callout badges */}
            {coords.map((pt) => {
              const pointRevealFrame =
                8 +
                (coords.length > 1
                  ? (pt.index / (coords.length - 1)) * drawDuration
                  : 0);
              const isHighlighted = pt.index === scene.highlight_index;
              const hasAnnotation = Boolean(pt.annotation);

              const dotScale = spring({
                fps,
                frame: Math.max(0, frame - pointRevealFrame),
                config: { damping: 14, stiffness: 180, mass: 0.6 },
              });

              const badgePop = spring({
                fps,
                frame: Math.max(0, frame - (pointRevealFrame + 4)),
                config: { damping: 13, stiffness: 150, mass: 0.7 },
              });

              const badgeLabel = pt.annotation
                ? `${pt.annotation} (${pt.value}${scene.y_unit})`
                : `${pt.value}${scene.y_unit}`;

              const badgeW = Math.max(130, badgeLabel.length * 11.5 + 30);

              return (
                <g key={`pt-${pt.index}`}>
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={(isHighlighted ? 10 : 6) * dotScale}
                    fill={isHighlighted ? scene.accent_color : COLORS.bgObsidian}
                    stroke={scene.accent_color}
                    strokeWidth={3.5}
                  />

                  {(isHighlighted || hasAnnotation) && badgePop > 0.02 && (
                    <g
                      transform={`translate(${pt.x}, ${pt.y - 24}) scale(${badgePop})`}
                      opacity={badgePop}
                    >
                      <rect
                        x={-badgeW / 2}
                        y={-46}
                        width={badgeW}
                        height={38}
                        rx={10}
                        fill={
                          isHighlighted
                            ? scene.accent_color
                            : COLORS.cardSurfaceElevated
                        }
                        stroke={
                          isHighlighted
                            ? scene.accent_color
                            : "rgba(255,255,255,0.18)"
                        }
                        strokeWidth={1.5}
                      />
                      <text
                        x={0}
                        y={-21}
                        textAnchor="middle"
                        fill={isHighlighted ? COLORS.bgObsidian : COLORS.textPrimary}
                        fontFamily={FONTS.mono}
                        fontSize={16}
                        fontWeight={700}
                      >
                        {badgeLabel}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    </AbsoluteFill>
  );
};
