"use client";

import "katex/dist/katex.min.css";
import katex from "katex";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { parseMarkdown } from "./markdown";

function math(latex: string, display: boolean) {
  try {
    return katex.renderToString(latex, { displayMode: display, throwOnError: false });
  } catch {
    return "";
  }
}

const INLINE = /(\*\*[^*]+\*\*|`[^`\n]+`|\*[^*\n]+\*|\[[^\]\n]+\]\([^)\s]+\)|\$[^$\n]+\$)/g;

/** Bold, italic, inline code, links and inline math. */
function inline(text: string): ReactNode[] {
  return text.split(INLINE).map((part, i) => {
    if (!part) return null;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return <code key={i} className="rounded bg-white/10 px-1 py-px font-mono text-[12px]">{part.slice(1, -1)}</code>;
    }
    if (part.startsWith("$") && part.endsWith("$") && part.length > 2) {
      return <span key={i} dangerouslySetInnerHTML={{ __html: math(part.slice(1, -1), false) }} />;
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) return <em key={i}>{part.slice(1, -1)}</em>;
    const link = part.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
    if (link) {
      // Only http(s) links are clickable
      return /^https?:\/\//i.test(link[2]) ? (
        <a key={i} href={link[2]} target="_blank" rel="noopener noreferrer" className="text-sky-400 underline underline-offset-2">
          {link[1]}
        </a>
      ) : (
        <span key={i}>{link[1]}</span>
      );
    }
    return part;
  });
}

/** Renders an agent reply. Every block carries its Markdown source in data-raw for "Add selection". */
export function AgentMarkdown({ text, className }: { text: string; className?: string }) {
  const blocks = parseMarkdown(text);

  return (
    <div className={cn("space-y-2 text-[13px] leading-relaxed text-zinc-200", className)}>
      {blocks.map((b, i) => {
        switch (b.type) {
          case "heading":
            return (
              <div key={i} data-raw={b.raw} className={cn("font-semibold text-zinc-50", b.level <= 2 ? "text-[15px]" : "text-[13.5px]")}>
                {inline(b.text)}
              </div>
            );
          case "paragraph":
            return <p key={i} data-raw={b.raw}>{inline(b.text)}</p>;
          case "quote":
            return (
              <blockquote key={i} data-raw={b.raw} className="border-l-2 border-sky-500/50 pl-3 text-zinc-300">
                {inline(b.text)}
              </blockquote>
            );
          case "list": {
            const Tag = b.style === "numbered" ? "ol" : "ul";
            return (
              <Tag key={i} data-raw={b.raw} className={cn("space-y-0.5 pl-5", b.style === "numbered" ? "list-decimal" : b.style === "bullet" ? "list-disc" : "list-none pl-1")}>
                {b.items.map((it, k) => (
                  <li key={k} className="marker:text-zinc-500">
                    {b.style === "checklist" && (
                      <span aria-hidden className="mr-1.5 inline-block w-3 text-sky-400">{b.checked[k] ? "☑" : "☐"}</span>
                    )}
                    {inline(it)}
                  </li>
                ))}
              </Tag>
            );
          }
          case "table":
            return (
              <div key={i} data-raw={b.raw} className="overflow-x-auto rounded-lg border border-white/10">
                <table className="w-full border-collapse text-[12px]">
                  <thead>
                    <tr className="bg-white/5">
                      {b.rows[0].map((c, k) => (
                        <th key={k} className="border-b border-white/10 px-2 py-1 text-left font-semibold">{inline(c)}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {b.rows.slice(1).map((r, ri) => (
                      <tr key={ri} className="border-t border-white/5">
                        {r.map((c, k) => <td key={k} className="px-2 py-1 align-top">{inline(c)}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case "code":
            return (
              <div key={i} data-raw={b.raw} className="overflow-hidden rounded-lg border border-white/10 bg-black/40">
                {b.language && (
                  <div className="border-b border-white/10 px-3 py-1 font-mono text-[10px] uppercase tracking-wide text-zinc-500">{b.language}</div>
                )}
                <pre className="overflow-x-auto p-3 font-mono text-[12px] leading-relaxed text-zinc-200"><code>{b.code}</code></pre>
              </div>
            );
          case "equation":
            return (
              <div
                key={i}
                data-raw={b.raw}
                className="overflow-x-auto rounded-lg bg-white/5 px-3 py-2 text-center"
                dangerouslySetInnerHTML={{ __html: math(b.latex, true) }}
              />
            );
        }
      })}
    </div>
  );
}
