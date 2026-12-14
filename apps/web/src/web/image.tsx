import type { ImgHTMLAttributes } from "react";

type ImageProps = ImgHTMLAttributes<HTMLImageElement> & {
  src: string;
  alt: string;
  fill?: boolean;
  priority?: boolean;
};

export default function Image({ fill, priority, style, alt, ...props }: ImageProps) {
  return <img alt={alt} decoding="async" loading={priority ? "eager" : "lazy"}
    fetchPriority={priority ? "high" : undefined}
    style={fill ? { position: "absolute", inset: 0, height: "100%", width: "100%", ...style } : style}
    {...props} />;
}
