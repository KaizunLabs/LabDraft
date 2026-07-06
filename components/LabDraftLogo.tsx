import Image from "next/image";

const LOGO_SRC = "/logo_transparent.png";

type Props = {
  className?: string;
  width?: number;
  height?: number;
  priority?: boolean;
  alt?: string;
};

/** Site-wide LabDraft mark — transparent PNG, no box styling on the img */
export default function LabDraftLogo({
  className = "",
  width = 38,
  height = 38,
  priority = false,
  alt = "LabDraft"
}: Props) {
  return (
    <Image
      src={LOGO_SRC}
      alt={alt}
      width={width}
      height={height}
      priority={priority}
      className={className}
    />
  );
}

export { LOGO_SRC };
