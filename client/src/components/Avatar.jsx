function hueFor(text) {
  let hash = 0;
  for (const ch of text) hash = (hash * 31 + ch.charCodeAt(0)) % 360;
  return hash;
}

export default function Avatar({ name, size = 40 }) {
  return (
    <div
      className="rounded-full flex items-center justify-center text-white font-semibold shrink-0 select-none"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.4,
        backgroundColor: `hsl(${hueFor(name)} 55% 42%)`,
      }}
    >
      {name.charAt(0).toUpperCase()}
    </div>
  );
}