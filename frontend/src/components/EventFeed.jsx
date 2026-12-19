import React from "react";
import { Radio } from "lucide-react";

const BADGE_CLASS = {
  Staked: "ev-staked",
  Unstaked: "ev-unstaked",
  EarlyUnstake: "ev-early",
  EthWithdrawn: "ev-withdrawn",
  RewardClaimed: "ev-claimed",
  Overclock: "ev-overclock",
  Halving: "ev-halving",
};

export function EventFeed({ events }) {
  return (
    <div className="panel-card">
      <div className="panel-title-row">
        <h2>
          <Radio size={20} className="accent-amber" />
          Flux Live Evenimente Blockchain (<code>contract.on</code>)
        </h2>
        <span className="live-indicator">
          <span className="dot-live" /> Ascultare în timp real
        </span>
      </div>

      {events.length === 0 ? (
        <div className="empty-state">
          Niciun eveniment emis încă în ultimele blocuri. Execută o tranzacție de Stake, Claim sau
          Withdraw pentru a vedea evenimentele capturate live prin <code>ethers.js</code>!
        </div>
      ) : (
        <div className="events-table">
          {events.map((ev) => {
            const shortMiner =
              ev.miner === "Protocol"
                ? "Protocol"
                : `${ev.miner.slice(0, 6)}...${ev.miner.slice(-4)}`;
            return (
              <div key={ev.key} className="event-row">
                <span className={`event-badge ${BADGE_CLASS[ev.type] || ""}`}>{ev.type}</span>
                <span className="event-detail">{ev.detail}</span>
                <span className="event-meta mono-text">
                  {shortMiner} • Bloc #{ev.blockNumber}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
