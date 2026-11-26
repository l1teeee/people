import { Fragment } from "react";

type StorySentenceProps = {
  chunks: readonly string[];
  aspects: readonly number[];
  registerTile: (index: number, canvas: HTMLCanvasElement | null) => void;
};

export function StorySentence({
  chunks,
  aspects,
  registerTile,
}: StorySentenceProps) {
  return (
    <p className="mx-auto max-w-[44rem] text-center text-[15px] font-medium leading-[2.6] sm:text-[17px] sm:leading-[2.9]">
      {chunks.map((chunk, index) => (
        <Fragment key={index}>
          {chunk}{" "}
          <span className="whitespace-nowrap">
            <span aria-hidden="true">[</span>
            <canvas
              ref={(canvas) => {
                registerTile(index, canvas);
              }}
              aria-hidden="true"
              className="mx-1 inline-block rounded-[2px] bg-foreground/10 align-middle"
              style={{ height: "2.5em", width: `${2.5 * aspects[index]}em` }}
            />
            <span aria-hidden="true">]</span>
          </span>{" "}
        </Fragment>
      ))}
    </p>
  );
}
