import { COVER_VIEWBOX, coverArt, titleSize } from "@/lib/cover";
import { shortTitle } from "@/lib/title";
import type { Book } from "@/lib/types";
import { cn } from "@/lib/utils";

export function BookCover({
  book,
  className,
  decorative = false,
  transitionName,
}: {
  book: Book;
  className?: string;
  /** Inside a card the link already names the book, so the cover stays unlabeled. */
  decorative?: boolean;
  /** Marks the book page cover as the landing spot of the card-to-cover morph (components/view-transitions.tsx). */
  transitionName?: string;
}) {
  const label = `Cover of ${book.title} by ${book.author}`;

  const title = shortTitle(book.title);
  const scene = coverArt(book);
  return (
    <div
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : label}
      aria-hidden={decorative || undefined}
      className={cn("cv", className)}
      data-cover={transitionName}
      style={{ background: scene.background }}
    >
      <svg className="cv-art" viewBox={COVER_VIEWBOX} preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
        {scene.shapes.map((shape, index) => (
          <path
            key={index}
            d={shape.d}
            fill={shape.fill}
            fillRule="evenodd"
            stroke={shape.stroke}
            strokeWidth={shape.strokeWidth}
            strokeLinejoin="round"
          />
        ))}
      </svg>
      <div className="cv-text">
        <span className="ct" style={{ fontSize: `${titleSize(title)}cqw`, color: scene.titleColor }}>{title}</span>
        <span className="ca" style={{ color: scene.authorColor }}>{book.author}</span>
      </div>
      <span className="cv-series" aria-hidden="true" style={{ color: scene.titleColor }}>
        Bibliotech · {book.category}
      </span>
    </div>
  );
}
