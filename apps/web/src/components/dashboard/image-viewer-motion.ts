/* Geometry and physics behind the attachment image viewer, kept free of the DOM
   so the feel of its edges, flicks and springs can be tested directly.
   Times are milliseconds, distances CSS pixels, velocities pixels per ms. */

import {
  ivmAdvanceChannel,
  ivmClamp,
  ivmElasticScale,
  ivmElasticView,
  ivmEvaluateSpring,
  ivmLandingVelocity,
  ivmPanLimits,
  ivmPinchView,
  ivmProject,
  ivmReleaseVelocityPlan,
  ivmResist,
  ivmSampleImageKeyframes,
  ivmSampleOpacityKeyframes,
  ivmSettleView,
  ivmSpringDurationMs,
  ivmStepSpring,
  ivmThumbnailView,
} from "#mbt/voice_workspace_models";
import {
  ivBurstVelocity,
  ivDoubleTapScale,
  ivMaxZoom,
  ivShouldDismiss,
  ivSwipeDirection,
} from "@xmatrix/core-mbt";

export type Point = { x: number; y: number };
export type Size = { width: number; height: number };
/** translate(x, y) scale(scale) about the image's centre, which rests at the viewport's centre. */
export type ViewTransform = { scale: number; x: number; y: number };
/** A rectangle by its centre, measured from the viewport's centre. */
export type CenteredRect = Point & Size;

export const FIT_VIEW: ViewTransform = { scale: 1, x: 0, y: 0 };
/** Below this the image counts as fitted: drags page and dismiss instead of panning. */
export const ZOOMED_SCALE = 1.01;

export function clamp(value: number, min: number, max: number) {
  return ivmClamp(value, min, max);
}

/** The deepest zoom: eight times the fitted size, or far enough to reach the image's own pixels. */
export function maxZoom(naturalScale: number) {
  return ivMaxZoom(naturalScale);
}

/** How far the image may move from the centre before one of its edges comes into view. */
export function panLimits(image: Size, viewport: Size, scale: number): Point {
  const p = ivmPanLimits(image.width, image.height, viewport.width, viewport.height, scale);
  return { x: p.x, y: p.y };
}

/** Two fingers keep the image points they first touched: spread sets the scale, their midpoint the place. */
export function pinchView(start: ViewTransform, startAnchor: Point, anchor: Point, scale: number): ViewTransform {
  const v = ivmPinchView(start.scale, start.x, start.y, startAnchor.x, startAnchor.y, anchor.x, anchor.y, scale);
  return { scale: v.scale, x: v.x, y: v.y };
}

/** Zoom while the image point under `anchor` stays where it is. */
export function zoomAt(view: ViewTransform, scale: number, anchor: Point): ViewTransform {
  return pinchView(view, anchor, anchor, scale);
}

/** Where a view comes to rest: scale within range, and no gap between an image edge and the viewport. */
export function settleView(
  view: ViewTransform,
  image: Size,
  viewport: Size,
  maxScale: number,
  anchor: Point = { x: 0, y: 0 },
): ViewTransform {
  const v = ivmSettleView(
    view.scale,
    view.x,
    view.y,
    image.width,
    image.height,
    viewport.width,
    viewport.height,
    maxScale,
    anchor.x,
    anchor.y,
  );
  return { scale: v.scale, x: v.x, y: v.y };
}

export function resist(value: number, min: number, max: number, dimension: number) {
  return ivmResist(value, min, max, dimension);
}

/** A view a finger is holding: inside the limits it follows 1:1, past them it strains against the edge. */
export function elasticView(view: ViewTransform, image: Size, viewport: Size): ViewTransform {
  const v = ivmElasticView(view.scale, view.x, view.y, image.width, image.height, viewport.width, viewport.height);
  return { scale: v.scale, x: v.x, y: v.y };
}

/** Pinching past fit or past the deepest zoom gives way slowly instead of stopping dead. */
export function elasticScale(scale: number, maxScale: number) {
  return ivmElasticScale(scale, maxScale);
}

/** Double tap zooms to where the image's own pixels are legible, at least 2x, and back to fit. */
export function doubleTapView(
  view: ViewTransform,
  anchor: Point,
  image: Size,
  viewport: Size,
  naturalScale: number,
): ViewTransform {
  const scale = ivDoubleTapScale(view.scale, naturalScale);
  if (scale === 1) return FIT_VIEW;
  return settleView(zoomAt(view, scale, anchor), image, viewport, maxZoom(naturalScale));
}

/** The view that fits the image inside its thumbnail, so open and close run on transform and opacity alone. */
export function thumbnailView(thumbnail: CenteredRect, image: Size): ViewTransform {
  const v = ivmThumbnailView(thumbnail.x, thumbnail.y, thumbnail.width, thumbnail.height, image.width, image.height);
  return { scale: v.scale, x: v.x, y: v.y };
}

export type MotionSample = Point & { time: number };

/** Velocity over the last 100ms, so a finger that paused before lifting reads as still. */
export function releaseVelocity(samples: readonly MotionSample[], window = 100): Point {
  const plan = ivmReleaseVelocityPlan(samples, window);
  if (plan.isBurst) {
    return { x: ivBurstVelocity(plan.dx), y: ivBurstVelocity(plan.dy) };
  }
  return { x: plan.vx, y: plan.vy };
}

/** Keep only what releaseVelocity reads. */
export function recordSample(samples: MotionSample[], sample: MotionSample, window = 100) {
  samples.push(sample);
  while (samples.length > 2 && sample.time - samples[0].time > window) samples.shift();
}

/** How far a flick would carry under scroll-view deceleration. */
export function project(velocity: number, decelerationRate = 0.998) {
  return ivmProject(velocity, decelerationRate);
}

export function swipeDirection(offset: number, velocity: number, pageWidth: number): -1 | 0 | 1 {
  return ivSwipeDirection(offset, velocity, pageWidth, offset + project(velocity));
}

/** Whether a vertical drag released here should close the viewer. */
export function shouldDismiss(offset: number, velocity: number, viewportHeight: number) {
  return ivShouldDismiss(offset, offset + project(velocity), viewportHeight);
}

/** Apple's parameters: `response` is the undamped period in ms, `damping` 1 settles with no overshoot. */
export type Spring = { response: number; damping: number };
export type Motion = { value: number; velocity: number };

/**
 * Exact damped-spring motion over one step, so any frame length stays stable.
 * @testonly
 */
export function stepSpring(motion: Motion, target: number, dt: number, spring: Spring): Motion {
  const m = ivmStepSpring(motion.value, motion.velocity, target, dt, spring.response, spring.damping);
  return { value: m.value, velocity: m.velocity };
}

/** The fastest a critically damped spring can leave `value` toward `target` and still land without overshooting it. */
export function landingVelocity(value: number, target: number, velocity: number, spring: Spring) {
  return ivmLandingVelocity(value, target, velocity, spring.response);
}

/** One animated number: at rest, springing to a target, or coasting inside bounds. */
export type Channel = Motion & {
  mode: "rest" | "spring" | "coast";
  target: number;
  min: number;
  max: number;
  spring: Spring;
  /** Closer than this, and slower than a fiftieth of it per ms, counts as arrived. */
  epsilon: number;
};

export function createChannel(value: number, epsilon: number): Channel {
  return { value, velocity: 0, mode: "rest", target: value, min: -Infinity, max: Infinity, spring: { response: 400, damping: 1 }, epsilon };
}

/** Put the channel at a value and drop its motion, as when a finger catches it. */
export function holdChannel(channel: Channel, value = channel.value) {
  channel.value = value;
  channel.velocity = 0;
  channel.target = value;
  channel.mode = "rest";
}

/** Retarget from wherever the channel is now, keeping its velocity unless one is handed over. */
export function springChannel(channel: Channel, target: number, spring: Spring, velocity = channel.velocity) {
  channel.target = target;
  channel.spring = spring;
  channel.velocity = velocity;
  channel.mode = "spring";
}

export function coastChannel(channel: Channel, min: number, max: number, velocity: number, edge: Spring) {
  channel.min = min;
  channel.max = max;
  channel.velocity = velocity;
  channel.spring = edge;
  channel.mode = "coast";
}

/** Advance one frame. False once the channel has come to rest. */
export function advanceChannel(channel: Channel, dt: number): boolean {
  const res = ivmAdvanceChannel(
    channel.value,
    channel.velocity,
    channel.mode,
    channel.target,
    channel.min,
    channel.max,
    channel.spring.response,
    channel.spring.damping,
    channel.epsilon,
    dt,
  );
  channel.value = res.value;
  channel.velocity = res.velocity;
  channel.target = res.target;
  channel.mode = res.mode as Channel["mode"];
  return res.active;
}

export type SpringTrack = { from: Motion; target: number; spring: Spring; epsilon: number };

/** Points sampled from a spring for Web Animations compositor keyframes. */
export const SPRING_KEYFRAMES = 48;

function toTrackInput(track: SpringTrack) {
  return {
    fromValue: track.from.value,
    fromVelocity: track.from.velocity,
    target: track.target,
    response: track.spring.response,
    damping: track.spring.damping,
    epsilon: track.epsilon,
  };
}

/** Analytical state of a damped spring `elapsed` ms after leaving `from` toward `target`. */
export function evaluateSpring(from: Motion, target: number, elapsed: number, spring: Spring): Motion {
  const m = ivmEvaluateSpring(from.value, from.velocity, target, elapsed, spring.response, spring.damping);
  return { value: m.value, velocity: m.velocity };
}

/** Time in ms until every track in the set comes within its settling threshold. */
export function springDurationMs(tracks: readonly SpringTrack[], maxMs = 800): number {
  return ivmSpringDurationMs(tracks.map(toTrackInput), maxMs);
}

/** Compositor-only transform + opacity keyframes sampled from exact springs. */
export function sampleImageKeyframes(
  tracks: { x: SpringTrack; y: SpringTrack; scale: SpringTrack; opacity?: SpringTrack },
  duration: number,
  samples = SPRING_KEYFRAMES,
): Keyframe[] {
  const dummy = toTrackInput(tracks.x);
  const frames = ivmSampleImageKeyframes(
    toTrackInput(tracks.x),
    toTrackInput(tracks.y),
    toTrackInput(tracks.scale),
    tracks.opacity !== undefined,
    tracks.opacity ? toTrackInput(tracks.opacity) : dummy,
    duration,
    samples,
  );
  return frames.map((f) => (f.hasOpacity ? { transform: f.transform, opacity: f.opacity } : { transform: f.transform }));
}

/** Compositor-only opacity keyframes sampled from an exact spring. */
export function sampleOpacityKeyframes(track: SpringTrack, duration: number, samples = SPRING_KEYFRAMES): Keyframe[] {
  return ivmSampleOpacityKeyframes(toTrackInput(track), duration, samples).map((opacity) => ({ opacity }));
}
