export function Plaque({
  office,
  hero = false,
  stamp = false,
}: {
  office: "president" | "chancellor";
  hero?: boolean;
  stamp?: boolean;
}) {
  return (
    <span className={`plaque ${office} ${hero ? "hero" : ""} ${stamp ? "stamp" : ""}`} aria-hidden={hero ? undefined : true}>
      <i />
      {office === "president" ? "President" : "Chancellor"}
    </span>
  );
}
