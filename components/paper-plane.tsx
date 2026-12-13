import desk from "./desk.module.css";

export function PaperPlane() {
  return (
    <div className={desk.plane}>
      <div className={desk.airframe} data-airframe>
        {[desk.port, desk.starboard].map(side => (
          <div key={side} className={side}>
            <span className={desk.keel} />
            <div className={desk.wing} data-wing>
              <span className={desk.paper} />
              <span className={desk.tip}>
                <span className={desk.sheen} />
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
