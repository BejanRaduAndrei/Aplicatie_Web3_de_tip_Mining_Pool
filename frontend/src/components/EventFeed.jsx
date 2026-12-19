import React from "react";

export function EventFeed({ events }) {
  return (
    <div className="module-bay">
      <div className="module-header">
        <div className="module-title">
          <span className="module-code">MOD-04</span>
          <span>Jurnal Serial Evenimente (Observer)</span>
        </div>
        <span className="module-spec" style={{ color: "var(--phosphor)" }}>
          contract.on(*) LIVE
          <span className="cursor-blink" />
        </span>
      </div>

      <div className="module-body">
        {events.length === 0 ? (
          <div className="empty-bay">
            [STREAM_WAITING] Ascultare activă pe canalul RPC. Semnează o tranzacție pentru a recepționa
            evenimente în timp real.
          </div>
        ) : (
          <div className="serial-console">
            {events.map((ev) => {
              const shortMiner =
                ev.miner === "Protocol"
                  ? "SYS.PROTOCOL"
                  : `${ev.miner.slice(0, 6)}..${ev.miner.slice(-4)}`;
              return (
                <div key={ev.key} className="serial-line">
                  <span className="serial-blk">
                    BLK#{String(ev.blockNumber).padStart(5, "0")}
                  </span>
                  <span className={`serial-tag tag-${ev.type}`}>[{ev.type}]</span>
                  <span className="serial-msg">{ev.detail}</span>
                  <span className="serial-addr">{shortMiner}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
