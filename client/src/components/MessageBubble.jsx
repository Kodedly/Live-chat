export default function MessageBubble({ message, own, showName }) {
  const time = new Date(message.createdAt).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <div className={`flex ${own ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[75%] rounded-lg px-3 py-1.5 shadow-sm ${
          own ? "bg-[#d9fdd3]" : "bg-white"
        }`}
      >
        {showName && !own && (
          <p className="text-xs font-semibold text-emerald-700">{message.username}</p>
        )}
        <p className="whitespace-pre-wrap break-words text-slate-800">{message.content}</p>
        <p className="mt-0.5 text-right text-[11px] text-slate-500">{time}</p>
      </div>
    </div>
  );
}