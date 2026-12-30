import { play } from './audio/audio.ts';
import { Coin, DieFace } from './Dice.tsx';
import { changeWallet, SKINS, useWallet, wear } from './wallet.ts';

export function CoinCount({ coins }: { coins: number }) {
  return <span className="coins"><Coin /><span key={coins}>{coins}</span><span className="sr"> Münzen</span></span>;
}

export function Shop({ onBack }: { onBack: () => void }) {
  const wallet = useWallet();
  return (
    <main className="page setup">
      <header className="setup-head">
        <div>
          <h1>Shop</h1>
          <p>Neue Würfel, gleiches Glück.</p>
        </div>
        <CoinCount coins={wallet.coins} />
      </header>
      <ul className="shop">
        {SKINS.map(({ id, name, price }) => {
          const owned = wallet.owned.includes(id);
          const worn = wallet.skin === id;
          return (
            <li key={id} className={worn ? 'is-worn' : ''}>
              <h2>{name}</h2>
              <span className="mini-dice" data-skin={id} aria-hidden="true">
                <DieFace value={1} /><DieFace value={2} /><DieFace value={6} />
              </span>
              <button className={owned || wallet.coins < price ? '' : 'primary'} disabled={worn || (!owned && wallet.coins < price)}
                aria-label={worn ? `${name} liegt auf dem Tisch` : owned ? `${name} nehmen` : `${name} für ${price} Münzen kaufen`}
                onClick={() => { play(owned ? 'die' : 'coin'); changeWallet((w) => wear(w, id)); }}>
                {worn ? 'Auf dem Tisch' : owned ? 'Nehmen' : <CoinCount coins={price} />}
              </button>
            </li>
          );
        })}
      </ul>
      <p>Münzen gibt es für jede beendete Partie, online am meisten.</p>
      <div className="actions"><button onClick={onBack}>Zurück</button></div>
    </main>
  );
}
