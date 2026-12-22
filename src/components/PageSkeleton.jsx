// Placeholders shown while the app's first data load is still running, laid out like the
// page they stand in for, so the page appears at its own size instead of a blank screen
// that jumps when the real one mounts. `.sk` blocks carry the shimmer (index.css).

const ROW_WIDTHS = ['62%', '48%', '70%', '40%', '66%', '54%', '58%']

// The profile: header, Rankings/History tabs, one raid card, equipment panel.
export function PlayerSkeleton() {
  return (
    <div className="player-page player-layout player-sk" aria-busy="true" aria-label="Loading profile">
      <div className="player-main">
        <div className="page-head">
          <span className="kicker">Player</span>
          <h2>
            <span className="sk sk-cell sk-player-name" />
          </h2>
          <div className="player-meta">
            {[90, 110, 70, 60, 200].map((w, i) => (
              <span key={i} className="sk sk-cell sk-pill" style={{ width: w }} />
            ))}
          </div>
          <div className="update-status" />
        </div>
        <div className="tabbar">
          <button className="tab active" disabled>
            Rankings
          </button>
          <button className="tab" disabled>
            History
          </button>
        </div>
        <div className="rank-controls" aria-hidden="true">
          <span className="sk sk-cell sk-controls" />
        </div>
        <div className="player-card" aria-hidden="true">
          <div className="card-head">
            <h3>
              <span className="sk sk-cell sk-card-title" />
            </h3>
            <span className="sk sk-cell sk-sm" />
          </div>
          <div className="table-scroll">
            <table className="meter rank-meter">
              <thead>
                <tr>
                  <th>Boss</th>
                  <th className="num">DPS</th>
                  <th className="num">Rank</th>
                  <th className="num">Duration</th>
                </tr>
              </thead>
              <tbody>
                {ROW_WIDTHS.map((w, i) => (
                  <tr key={i}>
                    <td className="name-cell">
                      <span className="sk sk-cell" style={{ width: w }} />
                    </td>
                    <td className="num">
                      <span className="sk sk-cell sk-sm" />
                    </td>
                    <td className="num">
                      <span className="sk sk-cell sk-sm" />
                    </td>
                    <td className="num">
                      <span className="sk sk-cell sk-sm" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <aside className="player-gear" aria-hidden="true">
        <div className="gear-head">
          <span className="kicker">Equipment</span>
          <span className="sk sk-cell sk-sm" />
        </div>
        <table className="gear-table">
          <tbody>
            {Array.from({ length: 16 }, (_, i) => (
              <tr key={i}>
                <td>
                  <span className="sk sk-cell" style={{ width: ROW_WIDTHS[i % ROW_WIDTHS.length] }} />
                </td>
                <td className="num">
                  <span className="sk sk-cell sk-xs" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </aside>
    </div>
  )
}

// Any other page waiting on the first load (a log, raid weeks…): a title and a table.
export function GenericSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <div className="page-head center">
        <h2>
          <span className="sk sk-cell sk-player-name" style={{ margin: '0 auto' }} />
        </h2>
        <span className="sk sk-cell sk-sm" style={{ margin: '0.4rem auto 0' }} />
      </div>
      <div className="player-card" aria-hidden="true">
        <table className="meter">
          <tbody>
            {Array.from({ length: 10 }, (_, i) => (
              <tr key={i} className="mp-sk-row">
                <td>
                  <span className="sk sk-cell" style={{ width: ROW_WIDTHS[i % ROW_WIDTHS.length] }} />
                </td>
                <td className="num">
                  <span className="sk sk-cell sk-sm" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
