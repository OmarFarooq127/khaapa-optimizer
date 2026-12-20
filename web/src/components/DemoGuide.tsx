import './DemoGuide.css';

const steps = [
  ['daily-inputs', 'Your inputs', 'See the starting stock, past sales and delivery already booked.'],
  ['forecast', 'Forecast', 'Follow Chocolatto from in-stock sales history to its seven-day forecast.'],
  ['timing', 'When to order', 'Compare placing an order now, waiting, or skipping a new order.'],
  ['buy', 'What to buy', 'Read the order in whole boxes and check how many items they hold.'],
  ['place', 'What to place today', 'Use the stock already in the shop and look ahead to delivery day.'],
  ['sample-timeline', 'Shop timeline', 'Step through delivery day and the next week to see how the plan changes.'],
  ['lab-timing', 'Model lab', 'Read the same order comparisons backward, starting with no new order.'],
  ['simplex', 'Simplex', 'Step through the two pivots in the worked example.'],
] as const;

type Props = {
  hash: string;
  navigate: (id: string) => void;
};

export default function DemoGuide({ hash, navigate }: Props) {
  const index = steps.findIndex(([id]) => `#${id}` === hash);
  const current = steps[index];
  const atStart = !hash || hash === '#demo-start';
  const next = steps[index + 1];

  function resetDemo() {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    window.location.reload();
  }

  return (
    <>
      {atStart && (
        <section id="demo-start" className="demo-intro" aria-labelledby="demo-title">
          <h1 id="demo-title">Plan a week at Khaapa</h1>
          <p>
            The Weekly sandbox starts with an empty shop and a demand estimate for one week.
            In this demo, Khaapa already has stock, sales records and a delivery on the way.
            Follow Chocolatto from the opening count to the shelf, then advance to delivery day and the next week.
          </p>
          <div className="demo-intro-actions">
            <button className="demo-primary" type="button" onClick={() => navigate('daily-inputs')}>
              Start with your inputs
            </button>
            <button type="button" onClick={() => navigate('weekly')}>Open the original Weekly sandbox</button>
          </div>
        </section>
      )}
      <aside className="demo-guide" aria-label="Demo walkthrough">
        <div className="demo-guide-inner">
          <nav className="demo-guide-steps" aria-label="Walkthrough steps">
            {steps.map(([id, label], i) => (
              <button
                type="button"
                key={id}
                aria-current={i === index ? 'step' : undefined}
                onClick={() => navigate(id)}
              >
                {label}
              </button>
            ))}
          </nav>
          <div className="demo-guide-current">
            <p>{current ? current[2] : 'Each date loads a complete sample of the same shop.'}</p>
            <div className="demo-guide-controls">
              <button
                type="button"
                disabled={index < 0}
                onClick={() => navigate(index > 0 ? steps[index - 1][0] : 'demo-start')}
              >
                Previous step
              </button>
              {next && (
                <button className="demo-primary" type="button" onClick={() => navigate(next[0])}>
                  Next step
                </button>
              )}
              <button type="button" onClick={resetDemo}>Reset demo</button>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
