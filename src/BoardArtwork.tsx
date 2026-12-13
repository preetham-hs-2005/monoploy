import type { IllustrationKind } from "./boardSymbols";
import type { ThemeId } from "./types";

export function BoardArtwork({ theme, scene, className }: {
  theme: ThemeId;
  scene: IllustrationKind | "center";
  className: string;
}) {
  return (
    <img
      className={className}
      src={`${import.meta.env.BASE_URL}board-art/${theme}/${scene}.jpg`}
      alt=""
      aria-hidden="true"
      draggable={false}
      decoding="async"
    />
  );
}
