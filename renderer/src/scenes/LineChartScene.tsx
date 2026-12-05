import React, { useMemo } from "react";
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { evolvePath, getPointAtLength, getLength } from "@remotion/paths";
import type { LineChartScene as LineChartSceneType } from "../types/storyboard";
import { CARD_STYLE, COLORS, FONTS, hexToRgba } from "../theme";

interface LineChartSceneProps {
  scene: LineChartSceneType;
}

export const LineChartScene: React.FC<LineChartSceneProps> = ({ scene }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const isPortrait = height > width;

  const chartW = isPortrait ? 900 : 1480;
  const chartH = isPortrait ? 760 : 560;
  const pad = isPortrait
    ? { top: 72, right: 56, bottom: 72, left: 96 }
    : { top: 64, right: 90, bottom: 72, left: 105 };

  const drawDuration = Math.max(30, Math.round(scene.duration_frames * 0.55));
  const drawProgress = interpolate(frame, [6, 6 + drawDuration], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const { coords, linePath, areaPath, yTicks, minVal, maxVal, thresholdY } =
    useMemo(() => {
      const pts = scene.data_points;
      const values = pts.map((p) => p.value);
      if (
        scene.threshold_value !== null &&
        scene.threshold_value !== undefined
      ) {
        values.push(scene.threshold_value);
      }
      const rawMin = Math.min(...values);
      const rawMax = Math.max(...values);
      const span = rawMax - rawMin || 1;
      const minV = rawMin - span * 0.14;
      const maxV = rawMax + span * 0.18;

      const plotW = chartW - pad.left - pad.right;
      const plotH = chartH - pad.top - pad.bottom;

      const mapped = pts.map((pt, i) => {
        const x =
          pts.length === 1
            ? pad.left + plotW / 2
            : pad.left + (i / (pts.length - 1)) * plotW;
        const y = pad.top + ((maxV - pt.value) / (maxV - minV)) * plotH;
        return { x, y, ...pt, index: i };
      });

      const dLine = mapped
        .map(
          (p, idx) =>
            `${idx === 0 ? "M" : "L"} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`
        )
        .join(" ");

      const baselineY = pad.top + plotH;
      const dArea =
        mapped.length > 0
          ? `${dLine} L ${mapped[mapped.length - 1].x.toFixed(2)} ${baselineY} L ${mapped[0].x.toFixed(2)} ${baselineY} Z`
          : "";

      const ticks = Array.from({ length: 5 }, (_, idx) => {
        const ratio = idx / 4;
        const val = maxV - ratio * (maxV - minV);
        const y = pad.top + ratio * plotH;
        return { val, y };
      });

      const threshY =
        scene.threshold_value !== null && scene.threshold_value !== undefined
          ? pad.top + ((maxV - scene.threshold_value) / (maxV - minV)) * plotH
          : null;

      return {
        coords: mapped,
        linePath: dLine,
        areaPath: dArea,
        yTicks: ticks,
        minVal: minV,
        maxVal: maxV,
        thresholdY: threshY,
      };
    }, [
      scene.data_points,
      scene.threshold_value,
      chartW,
      chartH,
      pad.left,
      pad.right,
      pad.top,
      pad.bottom,
    ]);

  const evolved = useMemo(
    () =>
      linePath
        ? evolvePath(drawProgress, linePath)
        : { strokeDasharray: "0", strokeDashoffset: 0 },
    [drawProgress, linePath]
  );

  // Leading-edge coordinates for dynamic camera tracking
  const leadPoint = useMemo(() => {
    const fallback = coords[0] ?? { x: chartW / 2, y: chartH / 2 };
    if (!linePath || coords.length <= 1) {
      return fallback;
    }
    const totalLen = getLength(linePath);
    const currentLen = Math.max(0, Math.min(totalLen, totalLen * drawProgress));
    return getPointAtLength(linePath, currentLen) ?? fallback;
  }, [linePath, coords, drawProgress, chartW, chartH]);

  const zoomTarget =
    scene.camera_zoom_target_index !== null &&
    scene.camera_zoom_target_index !== undefined
      ? coords[scene.camera_zoom_target_index]
      : coords[scene.highlight_index];

  const settleStartFrame = Math.round(scene.duration_frames * 0.55);
  const settleProgress = spring({
    fps,
    frame: Math.max(0, frame - settleStartFrame),
    config: { damping: 18, stiffness: 70, mass: 1.0 },
  });

  // Track leading edge during draw, then pan-and-zoom onto zoomTarget
  const trackX = interpolate(
    settleProgress,
    [0, 1],
    [leadPoint.x, zoomTarget ? zoomTarget.x : leadPoint.x]
  );
  const trackY = interpolate(
    settleProgress,
    [0, 1],
    [leadPoint.y, zoomTarget ? zoomTarget.y : leadPoint.y]
  );

  const cameraScale = interpolate(
    settleProgress,
    [0, 1],
    [1.06, isPortrait ? 1.2 : 1.28],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    }
  );

  const cameraTx = -(trackX - chartW / 2) * 0.34;
  const cameraTy = -(trackY - chartH / 2) * 0.34;

  const revealWidth =
    coords.length > 1
      ? pad.left + drawProgress * (chartW - pad.left - pad.right)
      : chartW;

  const headerOpacity = interpolate(frame, [0, 14], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const xLabelStride =
    coords.length > 6 ? Math.ceil(coords.length / (isPortrait ? 4 : 6)) : 1;

  // Radar ping animation at highlight_index
  const radarCycle = (frame % 42) / 42;
  const radarRadius = 10 + radarCycle * 32;
  const radarOpacity = (1 - radarCycle) * 0.75;

  return (
    <AbsoluteFill
      style={{
        paddingTop: isPortrait ? 140 : 68,
        paddingBottom: isPortrait ? 240 : 130,
        paddingLeft: isPortrait ? 48 : 110,
        paddingRight: isPortrait ? 48 : 110,
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
      }}
    >
      <div style={{ opacity: headerOpacity }}>
        <div
          style={{
            display: "flex",
            alignItems: isPortrait ? "flex-start" : "center",
            justifyContent: "space-between",
            flexDirection: isPortrait ? "column" : "row",
            gap: isPortrait ? 14 : 0,
          }}
        >
          <div>
            <h2
              style={{
                fontFamily: FONTS.sans,
                fontWeight: 800,
                fontSize: isPortrait ? 42 : 48,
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
                fontSize: isPortrait ? 22 : 24,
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
              backgroundColor: hexToRgba(scene.accent_color, 0.14),
              border: `1px solid ${hexToRgba(scene.accent_color, 0.4)}`,
              fontFamily: FONTS.mono,
              fontWeight: 700,
              fontSize: 18,
              color: scene.accent_color,
            }}
          >
            UNIT: {scene.y_unit || "VALUE"}
          </div>
        </div>
      </div>

      <div
        style={{
          ...CARD_STYLE,
          backgroundColor: "rgba(17, 22, 34, 0.88)",
          backdropFilter: "blur(14px)",
          willChange: "transform, opacity",
          transform: "translateZ(0)",
          padding: isPortrait ? "24px 20px" : "28px 32px",
          overflow: "hidden",
          position: "relative",
          flex: 1,
          marginTop: 24,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            width: chartW,
            height: chartH,
            transformOrigin: "center center",
            transform: `scale(${cameraScale}) translate(${cameraTx}px, ${cameraTy}px)`,
          }}
        >
          <svg
            width={chartW}
            height={chartH}
            viewBox={`0 0 ${chartW} ${chartH}`}
            style={{ overflow: "visible" }}
          >
            <defs>
              <linearGradient id="chart-area-grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={scene.accent_color} stopOpacity={0.38} />
                <stop offset="65%" stopColor={scene.accent_color} stopOpacity={0.08} />
                <stop offset="100%" stopColor={scene.accent_color} stopOpacity={0.0} />
              </linearGradient>
              <clipPath id="area-reveal-clip">
                <rect x={0} y={0} width={revealWidth} height={chartH} />
              </clipPath>
              {/* Multi-stop glowing drop-shadow filter */}
              <filter id="line-glow-multi" x="-25%" y="-25%" width="150%" height="150%">
                <feDropShadow
                  dx="0"
                  dy="0"
                  stdDeviation="8"
                  floodColor={scene.accent_color}
                  floodOpacity="0.8"
                />
                <feDropShadow
                  dx="0"
                  dy="6"
                  stdDeviation="14"
                  floodColor={scene.accent_color}
                  floodOpacity="0.35"
                />
              </filter>
            </defs>

            {yTicks.map((tick, idx) => (
              <g key={idx}>
                <line
                  x1={pad.left}
                  y1={tick.y}
                  x2={chartW - pad.right}
                  y2={tick.y}
                  stroke="rgba(255,255,255,0.07)"
                  strokeDasharray="4 6"
                  strokeWidth={1}
                />
                <text
                  x={pad.left - 16}
                  y={tick.y + 6}
                  textAnchor="end"
                  fill={COLORS.textMuted}
                  fontFamily={FONTS.mono}
                  fontSize={17}
                  fontWeight={500}
                >
                  {Math.abs(maxVal - minVal) >= 10
                    ? Math.round(tick.val)
                    : tick.val.toFixed(2)}
                  {scene.y_unit}
                </text>
              </g>
            ))}

            {/* Reference Threshold Line */}
            {thresholdY !== null && (
              <g>
                <line
                  x1={pad.left}
                  y1={thresholdY}
                  x2={chartW - pad.right}
                  y2={thresholdY}
                  stroke={COLORS.crimson}
                  strokeDasharray="8 6"
                  strokeWidth={2}
                  strokeOpacity={0.85}
                />
                <rect
                  x={chartW - pad.right - 190}
                  y={thresholdY - 30}
                  width={190}
                  height={26}
                  rx={6}
                  fill="rgba(255, 77, 109, 0.16)"
                  stroke="rgba(255, 77, 109, 0.55)"
                  strokeWidth={1}
                />
                <text
                  x={chartW - pad.right - 95}
                  y={thresholdY - 12}
                  textAnchor="middle"
                  fill={COLORS.crimson}
                  fontFamily={FONTS.mono}
                  fontSize={13}
                  fontWeight={700}
                >
                  {scene.threshold_label || `${scene.threshold_value}${scene.y_unit}`}
                </text>
              </g>
            )}

            {coords.map((pt) => {
              const showLabel =
                pt.index === 0 ||
                pt.index === coords.length - 1 ||
                pt.index === scene.highlight_index ||
                pt.index % xLabelStride === 0;
              if (!showLabel) return null;
              return (
                <text
                  key={`x-${pt.index}`}
                  x={pt.x}
                  y={chartH - 22}
                  textAnchor="middle"
                  fill={
                    pt.index === scene.highlight_index
                      ? COLORS.textPrimary
                      : COLORS.textMuted
                  }
                  fontFamily={FONTS.mono}
                  fontSize={16}
                  fontWeight={pt.index === scene.highlight_index ? 700 : 500}
                >
                  {pt.date}
                </text>
              );
            })}

            {areaPath && (
              <path
                d={areaPath}
                fill="url(#chart-area-grad)"
                clipPath="url(#area-reveal-clip)"
              />
            )}

            {linePath && (
              <path
                d={linePath}
                fill="none"
                stroke={scene.accent_color}
                strokeWidth={5.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={evolved.strokeDasharray}
                strokeDashoffset={evolved.strokeDashoffset}
                filter="url(#line-glow-multi)"
              />
            )}

            {/* Leading-edge glowing tracer dot */}
            {drawProgress > 0.02 && drawProgress < 0.99 && (
              <circle
                cx={leadPoint.x}
                cy={leadPoint.y}
                r={8}
                fill="#FFFFFF"
                stroke={scene.accent_color}
                strokeWidth={4}
              />
            )}

            {coords.map((pt) => {
              const pointRevealFrame =
                6 +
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
                  {/* Pulsing radar ping at highlight_index */}
                  {isHighlighted && frame >= pointRevealFrame && (
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={radarRadius}
                      fill="none"
                      stroke={scene.accent_color}
                      strokeWidth={2.5}
                      opacity={radarOpacity}
                    />
                  )}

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
                      transform={`translate(${pt.x}, ${pt.y - 26}) scale(${badgePop})`}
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
                            : "rgba(255,255,255,0.22)"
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
