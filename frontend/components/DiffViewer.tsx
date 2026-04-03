"use client";

interface Props {
  diff: string;
}

type LineType = "added" | "removed" | "header" | "meta" | "context";

function classifyLine(line: string): LineType {
  if (line.startsWith("+++") || line.startsWith("---")) return "header";
  if (line.startsWith("@@")) return "meta";
  if (line.startsWith("+")) return "added";
  if (line.startsWith("-")) return "removed";
  return "context";
}

const LINE_STYLES: Record<LineType, string> = {
  added: "bg-green-950 text-green-300",
  removed: "bg-red-950 text-red-300",
  header: "text-gray-500 bg-gray-950",
  meta: "bg-blue-950 text-blue-400",
  context: "text-gray-400",
};

export default function DiffViewer({ diff }: Props) {
  if (!diff) {
    return <p className="p-4 text-gray-600 text-sm">No diff available.</p>;
  }

  const lines = diff.split("\n");

  return (
    <div
      data-testid="diff-viewer"
      className="overflow-x-auto bg-gray-950 font-mono text-xs"
    >
      <table className="w-full border-collapse">
        <tbody>
          {lines.map((line, i) => {
            const type = classifyLine(line);
            return (
              <tr
                key={i}
                data-testid={`diff-line-${type}`}
                className={LINE_STYLES[type]}
              >
                <td className="select-none pl-2 pr-4 py-0.5 text-right text-gray-700 border-r border-gray-800 w-10">
                  {i + 1}
                </td>
                <td className="pl-3 py-0.5 whitespace-pre">{line}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
