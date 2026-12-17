import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { wsService } from '../services/WebSocketService';
import { feedback } from '../services/feedback';
import UnoLogo from '../components/UnoLogo';
import { seatColor } from '../theme';
import type { PlayerInfo, WsMessage } from '../types/game';
import './LobbyPage.css';

const CODE_LENGTH = 4;
const MAX_PLAYERS = 8;

function sanitizeCode(raw: string) {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH);
}

/* ---------- Room code entry: 4 big letter tiles ---------- */

function CodeTiles({ value, onChange, onComplete }: { value: string; onChange: (v: string) => void; onComplete?: () => void }) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);

  const setAt = (index: number, char: string) => {
    const chars = value.padEnd(CODE_LENGTH, ' ').split('');
    chars[index] = char || ' ';
    const next = sanitizeCode(chars.join('').replace(/ /g, ''));
    onChange(next);
    return next;
  };

  return (
    <div className="code-tiles" role="group" aria-label="Room code">
      {Array.from({ length: CODE_LENGTH }, (_, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          className={`code-tile ${value[i] ? 'filled' : ''}`}
          value={value[i] ?? ''}
          inputMode="text"
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          maxLength={CODE_LENGTH}
          aria-label={`Code letter ${i + 1}`}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            const typed = sanitizeCode(e.target.value);
            if (typed.length > 1) {
              // Pasted / autofilled several characters at once.
              const next = sanitizeCode(value.slice(0, i) + typed);
              onChange(next);
              refs.current[Math.min(next.length, CODE_LENGTH - 1)]?.focus();
              if (next.length === CODE_LENGTH) onComplete?.();
              return;
            }
            const next = setAt(i, typed);
            if (typed && i < CODE_LENGTH - 1) refs.current[i + 1]?.focus();
            if (typed && next.length === CODE_LENGTH) onComplete?.();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Backspace' && !value[i] && i > 0) {
              refs.current[i - 1]?.focus();
              setAt(i - 1, '');
              e.preventDefault();
            } else if (e.key === 'ArrowLeft' && i > 0) {
              refs.current[i - 1]?.focus();
            } else if (e.key === 'ArrowRight' && i < CODE_LENGTH - 1) {
              refs.current[i + 1]?.focus();
            }
          }}
        />
      ))}
    </div>
  );
}

/* ---------- Page ---------- */

export default function LobbyPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const codeFromLink = sanitizeCode(searchParams.get('code') ?? '');
  const mode = codeFromLink ? 'join' : searchParams.get('mode') || 'create';

  const [playerName, setPlayerName] = useState(sessionStorage.getItem('uno_player_name') || '');
  const [roomCode, setRoomCode] = useState(codeFromLink);

  const location = useLocation();
  const state = location.state as { roomId?: string; players?: PlayerInfo[] } | null;

  // State for waiting room
  const [joined, setJoined] = useState(!!state?.roomId);
  const [players, setPlayers] = useState<PlayerInfo[]>(state?.players || []);
  const [activeRoomId, setActiveRoomId] = useState(state?.roomId || '');

  // UI states
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [isConnecting, setIsConnecting] = useState(false);
  const [isReconnecting, setIsReconnecting] = useState(!!sessionStorage.getItem('uno_room_id') && !wsService.isConnected());
  const nameRef = useRef<HTMLInputElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);

  // The WebSocketService now automatically reconnects. We just need to trigger it
  // on mount if there's a saved room, and it's not already connected.
  useEffect(() => {
    const savedRoomId = sessionStorage.getItem('uno_room_id');
    if (savedRoomId && !wsService.isConnected()) {
      setIsReconnecting(true);
      setIsConnecting(true);
      wsService.connect(savedRoomId).catch(() => {
        setIsConnecting(false);
        setIsReconnecting(false);
        sessionStorage.removeItem('uno_room_id');
      });
    } else if (savedRoomId && wsService.isConnected()) {
      // If already connected, make sure we show the right state
      setIsReconnecting(false);
    }
  }, []);

  useEffect(() => {
    // Subscribe to WebSocket messages
    const unsubscribe = wsService.subscribe((msg: WsMessage) => {
      switch (msg.type) {
        case 'roomCreated':
          setActiveRoomId(msg.roomId);
          setPlayers(msg.players);
          setJoined(true);
          setIsConnecting(false);
          setIsReconnecting(false);
          sessionStorage.setItem('uno_room_id', msg.roomId);
          feedback('turn');
          break;
        case 'lobbyUpdate':
          setActiveRoomId(msg.roomId);
          setPlayers(msg.players);
          setJoined(true);
          setIsConnecting(false);
          setIsReconnecting(false);
          sessionStorage.setItem('uno_room_id', msg.roomId);
          break;
        case 'playerDisconnected':
          setPlayers(msg.players);
          break;
        case 'gameStateUpdate':
          // Game started, navigate to game page and pass the initial state
          navigate('/game', {
            replace: true,
            state: {
              publicState: msg.publicState,
              privateState: msg.privateState
            }
          });
          break;
        case 'leftRoom':
          setJoined(false);
          setActiveRoomId('');
          setPlayers([]);
          sessionStorage.removeItem('uno_room_id');
          break;
        case 'error':
          setErrorMsg(msg.message);
          setIsConnecting(false);
          setIsReconnecting(false);
          sessionStorage.removeItem('uno_room_id');
          break;
        case 'reconnecting':
          setIsReconnecting(true);
          break;
        case 'reconnected':
          setIsReconnecting(false);
          setIsConnecting(false);
          break;
      }
    });

    return () => {
      unsubscribe();
    };
  }, [navigate]);

  // A new player sitting down: a little chime.
  const prevCount = useRef(players.length);
  useEffect(() => {
    if (joined && players.length > prevCount.current) feedback('draw');
    prevCount.current = players.length;
  }, [players.length, joined]);

  const handleCreate = async () => {
    if (!playerName.trim()) return;
    setIsConnecting(true);
    setErrorMsg('');
    try {
      await wsService.connect();
      sessionStorage.setItem('uno_player_name', playerName.trim());
      wsService.sendAction('CREATE_ROOM', { playerName: playerName.trim() });
    } catch {
      setErrorMsg('Failed to connect to server.');
      setIsConnecting(false);
    }
  };

  const handleJoin = async () => {
    if (!playerName.trim() || roomCode.length < CODE_LENGTH) return;
    setIsConnecting(true);
    setErrorMsg('');
    try {
      await wsService.connect();
      sessionStorage.setItem('uno_player_name', playerName.trim());
      wsService.sendAction('JOIN_ROOM', {
        roomId: roomCode.toUpperCase(),
        playerName: playerName.trim()
      });
    } catch {
      setErrorMsg('Failed to connect to server.');
      setIsConnecting(false);
    }
  };

  const inviteUrl = `${window.location.origin}/?join=${activeRoomId}`;

  const flashCopied = (what: 'code' | 'link') => {
    setCopied(what);
    feedback('tap');
    setTimeout(() => setCopied(null), 2000);
  };

  const handleCopyCode = () => {
    navigator.clipboard?.writeText(activeRoomId).catch(() => {});
    flashCopied('code');
  };

  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleShare = async () => {
    if (canShare) {
      try {
        await navigator.share({
          title: 'Play UNO with me',
          text: `Join my UNO game! Room code: ${activeRoomId}`,
          url: inviteUrl,
        });
      } catch {
        // User closed the share sheet — nothing to do.
      }
      return;
    }
    navigator.clipboard?.writeText(inviteUrl).catch(() => {});
    flashCopied('link');
  };

  const handleStartGame = () => {
    wsService.sendAction('START_GAME');
  };

  const handleLeaveRoom = () => {
    wsService.sendAction('LEAVE_ROOM');
    sessionStorage.removeItem('uno_room_id');
    navigate('/');
  };

  const switchMode = (next: 'create' | 'join') => {
    setErrorMsg('');
    setSearchParams({ mode: next }, { replace: true });
  };

  const isHost = players.find(p => p.name === playerName)?.isHost || false;
  const hostIsDisconnected = players.find(p => p.isHost)?.isDisconnected || false;

  useEffect(() => {
    if (!joined) return; // Only trap if they are inside the lobby room

    window.history.pushState(null, '', window.location.href);
    const handlePopState = () => {
      wsService.sendAction('LEAVE_ROOM');
      sessionStorage.removeItem('uno_room_id');
      navigate('/');
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [joined, navigate]);

  if (isReconnecting && !joined) {
    return (
      <div className="page lobby-page lobby-loading">
        <UnoLogo width={150} />
        <h2>Finding your table…</h2>
      </div>
    );
  }

  /* ===== Pre-join: name + room code ===== */
  if (!joined) {
    const canSubmit = !!playerName.trim() && (mode === 'create' || roomCode.length === CODE_LENGTH) && !isConnecting;
    return (
      <div className="page lobby-page">
        <button type="button" className="icon-btn lobby-back" onClick={() => navigate('/')} aria-label="Back to home">
          ←
        </button>

        <motion.div
          className="lobby-logo"
          initial={{ scale: 0.7, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 260, damping: 18 }}
        >
          <UnoLogo width={150} />
        </motion.div>

        <motion.form
          className="lobby-card panel"
          initial={{ opacity: 0, y: 40, rotate: -2 }}
          animate={{ opacity: 1, y: 0, rotate: 0 }}
          transition={{ type: 'spring', stiffness: 220, damping: 22 }}
          onSubmit={(e) => {
            e.preventDefault();
            if (!canSubmit) return;
            if (mode === 'create') handleCreate();
            else handleJoin();
          }}
        >
          <div className="mode-switch" role="tablist" aria-label="Create or join">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'create'}
              className={mode === 'create' ? 'active' : ''}
              onClick={() => switchMode('create')}
            >
              New room
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'join'}
              className={mode === 'join' ? 'active' : ''}
              onClick={() => switchMode('join')}
            >
              Join room
            </button>
            <span className={`mode-thumb ${mode}`} aria-hidden="true" />
          </div>

          <label className="form-label" htmlFor="player-name-input">Your name</label>
          <input
            id="player-name-input"
            ref={nameRef}
            className="input"
            type="text"
            placeholder="e.g. Sam"
            value={playerName}
            onChange={(e) => setPlayerName(e.target.value)}
            maxLength={20}
            autoComplete="nickname"
            enterKeyHint={mode === 'join' ? 'next' : 'go'}
          />

          <AnimatePresence initial={false}>
            {mode === 'join' && (
              <motion.div
                key="code"
                className="code-section"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
              >
                <span className="form-label">Room code</span>
                <CodeTiles
                  value={roomCode}
                  onChange={setRoomCode}
                  onComplete={() => submitRef.current?.focus()}
                />
              </motion.div>
            )}
          </AnimatePresence>

          {errorMsg && (
            <motion.p className="form-error" role="alert" initial={{ x: -8 }} animate={{ x: [8, -6, 4, 0] }}>
              {errorMsg}
            </motion.p>
          )}

          <button
            id="lobby-submit-btn"
            ref={submitRef}
            type="submit"
            className={`btn btn-lg btn-block ${mode === 'create' ? 'btn-primary' : 'btn-red'}`}
            disabled={!canSubmit}
          >
            {isConnecting ? 'Connecting…' : mode === 'create' ? 'Create room' : 'Take a seat'}
          </button>
        </motion.form>
      </div>
    );
  }

  /* ===== Waiting room: players sit around the table ===== */
  const myIndex = Math.max(0, players.findIndex(p => p.name === playerName));
  // Rotate so you sit at the bottom of the table, then go clockwise.
  const seated = players.map((_, k) => players[(myIndex + k) % players.length]);
  const canStart = players.length >= 2;

  return (
    <div className="page lobby-page waiting">
      <header className="waiting-header">
        <h1 className="waiting-title">Waiting room</h1>
        <span className="waiting-count">
          {players.length}/{MAX_PLAYERS} players
        </span>
      </header>

      <div className="lobby-table">
        <div className="lobby-table-felt" aria-hidden="true" />

        {/* Room code in the middle of the table */}
        <div className="table-code">
          <span className="table-code-label">Room code</span>
          <button type="button" id="copy-room-code-btn" className="table-code-value" onClick={handleCopyCode} aria-label={`Room code ${activeRoomId}, tap to copy`}>
            {activeRoomId.split('').map((ch, i) => (
              <span key={i} className="code-chip">{ch}</span>
            ))}
          </button>
          <span className="table-code-hint">{copied === 'code' ? 'Copied!' : 'Tap to copy'}</span>
        </div>

        {/* 8 seats around the oval */}
        {Array.from({ length: MAX_PLAYERS }, (_, k) => {
          const angle = ((90 + k * (360 / MAX_PLAYERS)) * Math.PI) / 180;
          const left = 50 + 45 * Math.cos(angle);
          const top = 50 + 43 * Math.sin(angle);
          const player = seated[k];
          const colorIndex = player ? players.indexOf(player) : 0;
          return (
            <div key={k} className="lobby-seat-pos" style={{ left: `${left}%`, top: `${top}%` }}>
              <AnimatePresence mode="popLayout">
                {player ? (
                  <motion.div
                    key={player.name}
                    className={`lobby-seat ${player.isDisconnected ? 'offline' : ''} ${k === 0 ? 'me' : ''}`}
                    style={{ '--seat-color': seatColor(colorIndex) } as React.CSSProperties}
                    initial={{ scale: 0, rotate: -30 }}
                    animate={{ scale: 1, rotate: 0 }}
                    exit={{ scale: 0, opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 16 }}
                  >
                    {player.isHost && <span className="seat-crown" aria-label="Host">👑</span>}
                    <span className="lobby-seat-avatar">{player.name.charAt(0).toUpperCase()}</span>
                    <span className="lobby-seat-name">{k === 0 ? 'You' : player.name}</span>
                  </motion.div>
                ) : (
                  <motion.div
                    key="empty"
                    className="lobby-seat empty"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    aria-hidden="true"
                  >
                    <span className="lobby-seat-avatar">+</span>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>

      <button type="button" className="btn btn-blue btn-block share-btn" onClick={handleShare}>
        {canShare ? '📨 Invite friends' : copied === 'link' ? '✓ Invite link copied' : '🔗 Copy invite link'}
      </button>

      {errorMsg && <p className="form-error on-felt" role="alert">{errorMsg}</p>}

      <div className="waiting-actions">
        {isHost || hostIsDisconnected ? (
          <button
            id="start-game-btn"
            type="button"
            className="btn btn-primary btn-lg btn-block"
            onClick={handleStartGame}
            disabled={!canStart}
          >
            {canStart ? (isHost ? 'Deal the cards!' : 'Host offline — start anyway') : 'Waiting for players…'}
          </button>
        ) : (
          <p className="waiting-note">
            <span className="dots" aria-hidden="true"><i /><i /><i /></span>
            Waiting for the host to deal
          </p>
        )}
        <button id="leave-room-btn" type="button" className="btn btn-ghost btn-block" onClick={handleLeaveRoom}>
          Leave room
        </button>
      </div>
    </div>
  );
}
