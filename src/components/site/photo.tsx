import Image from "next/image";
import type { CSSProperties } from "react";
import type { Photo } from "@/content/site";
import { CameraIcon } from "@/components/icons";

type Props = {
  photo: Photo;
  /** CSS aspect-ratio, e.g. "4 / 5". Omit when the parent sets the size. */
  ratio?: string;
  sizes?: string;
  priority?: boolean;
  className?: string;
  style?: CSSProperties;
  /** Hide the shot description on small placements; the "photo to come" tag stays. */
  compact?: boolean;
  placeholderLabel?: string;
};

/** A photograph, or a clearly labelled placeholder that describes the shot to take. */
export function SitePhoto({ photo, ratio, sizes = "100vw", priority, className, style, compact, placeholderLabel = "תמונה תתווסף" }: Props) {
  const classes = ["s-photo", compact ? "s-photo--hide-brief" : "", className ?? ""].filter(Boolean).join(" ");
  return (
    <figure className={classes} data-tone={photo.tone ?? "olive"} style={{ aspectRatio: ratio, ...style }}>
      {photo.src ? (
        <div className="s-photo__media">
          <Image src={photo.src} alt={photo.alt} fill sizes={sizes} priority={priority} />
        </div>
      ) : (
        <div className="s-photo__placeholder" role="img" aria-label={photo.alt}>
          <span className="s-photo__tag" aria-hidden="true"><CameraIcon size={14} /> {placeholderLabel}</span>
          <p className="s-photo__brief" aria-hidden="true">{photo.brief}</p>
        </div>
      )}
    </figure>
  );
}
