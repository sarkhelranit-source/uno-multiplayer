import { useState, useCallback, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate, useLocation } from 'react-router-dom';
import PlayerHand from '../components/PlayerHand';
import type { PlayOrigin } from '../components/PlayerHand';
import OpponentArc from '../components/OpponentArc';
import type { Opponent } from '../components/OpponentArc';
import TableCenter from '../components/TableCenter';
import ColorPicker from '../components/ColorPicker';
import BottomSheet from '../components/BottomSheet';
import UnoLogo from '../components/UnoLogo';
import EmojiReactionTray from '../components/EmojiReactionTray';
import FloatingReaction from '../components/FloatingReaction';
import { CARD_HEX, seatColor } from '../theme';
import { useTableAnimations } from '../hooks/useTableAnimations';
import { wsService } from '../services/WebSocketService';
import { feedback, toggleMuted, useMuted } from '../services/feedback';
import type { WsMessage, PublicGameState, PrivateGameState } from '../types/game';
import './GamePage.css';

const COLOR_HEX: Record<string, string> = {
  red: CARD_HEX.red,
  blue: CARD_HEX.blue,
  green: CARD_HEX.green,
  yellow: CARD_HEX.yellow,
};


export default function GamePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const muted = useMuted();

  // Core Game State
  const [publicState, setPublicState] = useState<PublicGameState | null>(location.state?.publicState || null);
  const [privateState, setPrivateState] = useState<PrivateGameState | null>(location.state?.privateState || null);

  // UI State
  const [isReconnecting, setIsReconnecting] = useState(!wsService.isConnected());
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [pendingWildCardId, setPendingWildCardId] = useState<string | null>(null);
  const [localUnoCalled, setLocalUnoCalled] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [timeLeftMs, setTimeLeftMs] = useState<number>(30_000);
  const [kickoutReason, setKickoutReason] = useState<string | null>(null);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const [isProcessingMove, setIsProcessingMove] = useState(false);

  // UNO Animation states
  const [showUnoCelebration, setShowUnoCelebration] = useState(false);
  const [unoWarningMessage, setUnoWarningMessage] = useState<string | null>(null);

  // Color splash states
  const [splashColor, setSplashColor] = useState<string | null>(null);
  const previousTopCardIdRef = useRef<string | null>(null);

  // Table motion: discard history, card flights, turn chime
  const { discard, landingCardId, pendingPlayRef } = useTableAnimations(publicState, privateState?.myPlayerIndex ?? -1);

  // Victory state
  const [victoryPhase, setVictoryPhase] = useState<'none' | 'pulse' | 'confetti' | 'celebration'>('none');
  const [wantsToReturn, setWantsToReturn] = useState(false);
  const wantsToReturnRef = useRef(wantsToReturn);

  useEffect(() => {
    wantsToReturnRef.current = wantsToReturn;
  }, [wantsToReturn]);

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  // Emoji Reactions
  const [activeReactions, setActiveReactions] = useState<Array<{ id: string; emoji: string; playerName: string }>>([]);

  const handleReactionComplete = useCallback((id: string) => {
    setActiveReactions(prev => prev.filter(r => r.id !== id));
  }, []);

  // Orchestrate victory animation
  useEffect(() => {
    if (publicState?.status === 'finished') {
      const iWon = publicState.winner === publicState.players[privateState?.myPlayerIndex ?? 0]?.name;
      feedback(iWon ? 'win' : 'lose');
      const t1 = setTimeout(() => setVictoryPhase('pulse'), 500);
      const t2 = setTimeout(() => setVictoryPhase('confetti'), 900);
      const t3 = setTimeout(() => setVictoryPhase('celebration'), 1800);
      return () => {
        clearTimeout(t1);
        clearTimeout(t2);
        clearTimeout(t3);
      };
    } else {
      setVictoryPhase('none');
    }
    // Only fire when the status changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [publicState?.status]);


  useEffect(() => {
    if (publicState?.lastAction) {
      const actionStr = publicState.lastAction;

      // Check if it's an UNO call action
      if (actionStr.includes('called UNO!')) {
        setToastMessage(null);
        feedback('uno');
        // Is it the local player?
        const myPlayerName = publicState.players[privateState?.myPlayerIndex || 0]?.name;
        if (actionStr.startsWith(myPlayerName)) {
          setShowUnoCelebration(true);
          setTimeout(() => setShowUnoCelebration(false), 3000);
        } else {
          setUnoWarningMessage(actionStr);
          setTimeout(() => setUnoWarningMessage(null), 3000);
        }
      } else {
        // Standard action toast — show "You" instead of the local player's name
        const myPlayerName = publicState.players[privateState?.myPlayerIndex || 0]?.name;
        const displayAction = myPlayerName && actionStr.startsWith(myPlayerName)
          ? actionStr.replace(myPlayerName, 'You')
          : actionStr;
        setToastMessage(displayAction);
        const timer = setTimeout(() => {
          setToastMessage(null);
        }, 3500);
        return () => clearTimeout(timer);
      }
    }
  }, [publicState?.lastAction, publicState?.players, privateState?.myPlayerIndex]);

  const splashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (publicState?.topCard && publicState?.currentColor) {
      if (
        previousTopCardIdRef.current &&
        previousTopCardIdRef.current !== publicState.topCard.id &&
        publicState.topCard.color === 'wild'
      ) {
        // New wild card played — clear any existing timer and start fresh
        if (splashTimerRef.current) clearTimeout(splashTimerRef.current);
        setSplashColor(publicState.currentColor);
        feedback('wild');
        splashTimerRef.current = setTimeout(() => {
          setSplashColor(null);
          splashTimerRef.current = null;
        }, 2000);
      }
      previousTopCardIdRef.current = publicState.topCard.id;
    }
    // No cleanup — the ref-based timer must survive effect re-runs
  }, [publicState?.topCard, publicState?.currentColor]);

  // Turn Timer Countdown
  useEffect(() => {
    if (privateState?.hand.length !== 1) {
      setLocalUnoCalled(false);
    }
  }, [privateState?.hand.length]);

  useEffect(() => {
    if (publicState?.status !== 'playing' || !publicState.turnStartedAt) {
      return;
    }

    const updateTimer = () => {
      const elapsed = Date.now() - publicState.turnStartedAt!;
      const remaining = Math.max(0, 30_000 - elapsed);
      setTimeLeftMs(remaining);

      // If timer hits 0, the current player sends TIMEOUT.
      // If the current player's browser is closed/dead, they won't send it.
      // To prevent the game from getting stuck, OTHER players will also send the TIMEOUT action
      // as a fallback if the timer goes 2 seconds past 0.
      if (remaining === 0) {
        const targetPlayer = publicState.players[publicState.currentPlayerIndex];
        const isCurrentPlayer = privateState?.myPlayerIndex === publicState.currentPlayerIndex;
        if (isCurrentPlayer) {
          wsService.sendAction('TIMEOUT', { targetSessionId: targetPlayer?.sessionId });
        } else if (elapsed >= 32_000) {
          wsService.sendAction('TIMEOUT', { targetSessionId: targetPlayer?.sessionId });
        }
      }
    };

    updateTimer(); // Call immediately
    const intervalId = setInterval(updateTimer, 1000);

    return () => clearInterval(intervalId);
  }, [publicState?.status, publicState?.turnStartedAt, publicState?.currentPlayerIndex, privateState?.myPlayerIndex]);

  useEffect(() => {
    // Always ensure connection on mount.
    // In SPA navigation, it's already connected. On reload, this reconnects.
    const savedRoomId = sessionStorage.getItem('uno_room_id');
    if (savedRoomId) {
      wsService.connect(savedRoomId).catch(() => {
        sessionStorage.removeItem('uno_room_id');
        navigate('/');
      });
    } else {
      // No saved room, go home
      navigate('/');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Run only on mount

  useEffect(() => {
    // Intercept back button to show leave confirmation instead of unloading the game
    window.history.pushState(null, '', window.location.href);

    const handlePopState = () => {
      // Re-push the state to prevent actually navigating back
      window.history.pushState(null, '', window.location.href);
      setShowLeaveConfirm(true);
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);


  useEffect(() => {
    const unsubscribe = wsService.subscribe((msg: WsMessage) => {
      switch (msg.type) {
        case 'gameStateUpdate':
          setPublicState(msg.publicState);
          setPrivateState(msg.privateState);
          setIsReconnecting(false);
          setIsProcessingMove(false);
          break;
        case 'playerDisconnected':
          setPublicState(prev => {
            if (!prev) return prev;
            return {
              ...prev,
              players: prev.players.map(p =>
                p.name === msg.playerName ? { ...p, isDisconnected: true } : p
              ),
              lastAction: `${msg.playerName} disconnected.`
            };
          });
          break;
        case 'leftRoom':
          sessionStorage.removeItem('uno_room_id');
          if (msg.reason) {
            setKickoutReason(msg.reason);
            wsService.disconnect();
          } else {
            navigate('/');
          }
          break;
        case 'error':
          // If reconnection failed (room gone, player not found), go home
          if (!publicState) {
            sessionStorage.removeItem('uno_room_id');
            navigate('/');
          } else {
            // Show error as a toast if game is active (e.g. backend rejected a card play)
            pendingPlayRef.current = null;
            setToastMessage(msg.message);
            setTimeout(() => setToastMessage(null), 3000);
            setIsProcessingMove(false);
          }
          break;
        case 'reconnecting':
          setIsReconnecting(true);
          break;
        case 'reconnected':
          setIsReconnecting(false);
          break;
        case 'lobbyUpdate':
          // The host has returned everyone to the lobby — navigate all players
          navigate('/lobby', { state: { roomId: msg.roomId, players: msg.players } });
          break;
        case 'reaction':
          setActiveReactions(prev => [
            ...prev,
            { id: Date.now().toString() + Math.random(), emoji: msg.emoji, playerName: msg.playerName }
          ]);
          break;
      }
    });

    return () => unsubscribe();
  }, [navigate, publicState, pendingPlayRef]);

  const handlePlayCard = useCallback((cardId: string, origin?: PlayOrigin) => {
    if (!privateState || !publicState || isProcessingMove) return;

    const card = privateState.hand.find(c => c.id === cardId);
    if (!card) return;

    // Check if playable
    if (!privateState.playableCardIds.includes(cardId)) {
      return;
    }

    // Remember where the card was, so it can fly to the pile once the server confirms.
    pendingPlayRef.current = { cardId, origin };

    // If it's a wild card, show color picker first
    if (card.color === 'wild') {
      setPendingWildCardId(cardId);
      setShowColorPicker(true);
      return;
    }

    setIsProcessingMove(true);
    wsService.sendAction('PLAY_CARD', { cardId, unoCalled: localUnoCalled });
    if (localUnoCalled) setLocalUnoCalled(false);
  }, [privateState, publicState, localUnoCalled, isProcessingMove, pendingPlayRef]);

  const handleColorSelected = useCallback((color: string) => {
    if (!pendingWildCardId || isProcessingMove) return;

    setIsProcessingMove(true);
    wsService.sendAction('PLAY_CARD', {
      cardId: pendingWildCardId,
      wildColor: color,
      unoCalled: localUnoCalled
    });

    setShowColorPicker(false);
    setPendingWildCardId(null);
    if (localUnoCalled) setLocalUnoCalled(false);
  }, [pendingWildCardId, localUnoCalled, isProcessingMove]);

  const handleColorPickerClose = useCallback(() => {
    setShowColorPicker(false);
    setPendingWildCardId(null);
    pendingPlayRef.current = null;
  }, [pendingPlayRef]);

  const handleDrawCard = useCallback(() => {
    if (isProcessingMove) return;
    setIsProcessingMove(true);
    wsService.sendAction('DRAW_CARD');
  }, [isProcessingMove]);

  const handleCallUno = useCallback(() => {
    if (isProcessingMove) return;
    setIsProcessingMove(true);
    setLocalUnoCalled(true);
    wsService.sendAction('CALL_UNO');
  }, [isProcessingMove]);

  const handlePassTurn = useCallback(() => {
    if (isProcessingMove) return;
    setIsProcessingMove(true);
    wsService.sendAction('PASS_AFTER_DRAW');
  }, [isProcessingMove]);

  const handleReturnToLobby = useCallback(() => {
    if (publicState?.status === 'waiting') {
      navigate('/lobby', { state: { roomId: publicState.roomId, players: publicState.players } });
      return;
    }

    wantsToReturnRef.current = true;
    setWantsToReturn(true);

    const myIndex = privateState?.myPlayerIndex;
    const myPlayer = myIndex !== undefined ? publicState?.players[myIndex] : undefined;
    if (myPlayer?.isHost) {
      wsService.sendAction('RETURN_TO_LOBBY');
    } else {
      const host = publicState?.players.find(p => p.isHost);
      if (host?.isDisconnected) {
        wsService.sendAction('RETURN_TO_LOBBY');
      }
    }
  }, [publicState, privateState, navigate]);

  const handleLeaveHome = () => {
    sessionStorage.removeItem('uno_room_id');
    wsService.disconnect();
    navigate('/');
  };

  if (!publicState || !privateState || isReconnecting || !publicState.topCard) {
    return (
      <div className="game-page game-loading">
        <UnoLogo width={160} />
        <h2>{isReconnecting ? 'Reconnecting to the table…' : 'Shuffling the deck…'}</h2>
      </div>
    );
  }

  // Use the authoritative player index from the backend's private state.
  // The backend knows exactly which player we are (by connectionId),
  // so this is always correct regardless of session/connection lifecycle.
  const myPlayerIndex = privateState.myPlayerIndex;
  const players = publicState.players;
  const me = players[myPlayerIndex];

  // Opponents in seating order, starting with the player after you.
  const opponents: Opponent[] = [];
  for (let step = 1; step < players.length; step++) {
    const index = (myPlayerIndex + step) % players.length;
    const p = players[index];
    opponents.push({
      name: p.name,
      playerIndex: index,
      cardCount: p.cardCount || 0,
      hasCalledUno: !!p.hasCalledUno,
      isDisconnected: !!p.isDisconnected,
      isCurrentTurn: index === publicState.currentPlayerIndex,
    });
  }

  // Check if it's OUR turn
  const amICurrentPlayer = myPlayerIndex === publicState.currentPlayerIndex;
  const currentPlayer = players[publicState.currentPlayerIndex];
  const isPlaying = publicState.status === 'playing';
  const lowTime = timeLeftMs < 10_000;
  const showUnoButton = privateState.hand.length === 1 && !me?.hasCalledUno && !localUnoCalled;
  const iWon = publicState.winner === me?.name;
  const winnerIndex = players.findIndex(p => p.name === publicState.winner);

  // Format the time remaining
  const formatTime = (ms: number) => {
    const totalSeconds = Math.ceil(ms / 1000);
    const m = Math.floor(totalSeconds / 60);
    const s = totalSeconds % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const bannerSeatColor = seatColor(publicState.currentPlayerIndex);

  return (
    <div className="game-page">
      {/* ===== HUD ===== */}
      <header className="game-hud">
        <button type="button" className="icon-btn" onClick={() => setShowLeaveConfirm(true)} aria-label="Leave game">
          ✕
        </button>
        <UnoLogo width={58} className="hud-logo" />
        <span className="hud-chip glass">
          Room <b>{publicState.roomId}</b>
        </span>
        <span className="hud-spacer" />
        <button
          type="button"
          className="icon-btn"
          onClick={toggleMuted}
          aria-label={muted ? 'Turn sound on' : 'Turn sound off'}
          aria-pressed={!muted}
        >
          {muted ? '🔇' : '🔊'}
        </button>
      </header>

      {/* ===== Opponents ===== */}
      <OpponentArc opponents={opponents} />

      {/* ===== Table ===== */}
      <motion.div
        className="table-wrap"
        animate={victoryPhase === 'pulse' ? { x: [0, -15, 15, -15, 15, -10, 10, -5, 5, 0], y: [0, 10, -10, 10, -10, 5, -5, 0] } : { x: 0, y: 0 }}
        transition={{ duration: 0.5 }}
      >
        <TableCenter
          discard={discard.length ? discard : [publicState.topCard]}
          hiddenTopId={landingCardId}
          currentColor={publicState.currentColor}
          direction={publicState.direction}
          drawPileCount={publicState.drawPileCount}
          pendingDrawCount={publicState.pendingDrawCount}
          canDraw={amICurrentPlayer && isPlaying && !privateState.hasDrawn && !isProcessingMove}
          canPass={amICurrentPlayer && isPlaying && !!privateState.hasDrawn && !isProcessingMove}
          onDraw={handleDrawCard}
          onPass={handlePassTurn}
        />

        {/* Action feed */}
        <AnimatePresence>
          {toastMessage && (
            <motion.div
              key={toastMessage}
              className="action-toast"
              role="status"
              initial={{ opacity: 0, y: 10, x: '-50%' }}
              animate={{ opacity: 1, y: 0, x: '-50%' }}
              exit={{ opacity: 0, y: -6, x: '-50%' }}
            >
              {toastMessage}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* ===== Turn row: reactions · banner · UNO ===== */}
      <div className="turn-row">
        <EmojiReactionTray onSendReaction={(emoji) => wsService.sendAction('SEND_REACTION', { emoji })} />

        {isPlaying && (
          <motion.div
            key={amICurrentPlayer ? 'mine' : `wait-${publicState.currentPlayerIndex}`}
            className={`turn-banner ${amICurrentPlayer ? 'mine' : ''} ${lowTime ? 'low-time' : ''}`}
            initial={{ opacity: 0, y: 8, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: 'spring', stiffness: 420, damping: 24 }}
            role="status"
          >
            {!amICurrentPlayer && (
              <span className="banner-avatar" style={{ '--seat-color': bannerSeatColor } as React.CSSProperties}>
                {(currentPlayer?.name ?? '?').charAt(0).toUpperCase()}
              </span>
            )}
            <span className="banner-text">
              {amICurrentPlayer ? 'Your turn!' : `${currentPlayer?.name ?? 'Someone'}'s turn`}
            </span>
            {publicState.turnStartedAt && (
              <span className="banner-timer">⏱ {formatTime(timeLeftMs)}</span>
            )}
          </motion.div>
        )}

        <div className="uno-slot">
          <AnimatePresence>
            {showUnoButton && (
              <motion.button
                id="call-uno-btn"
                type="button"
                className="uno-call-btn"
                onClick={handleCallUno}
                initial={{ scale: 0, rotate: -30 }}
                animate={{ scale: 1, rotate: -6 }}
                exit={{ scale: 0, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 420, damping: 14 }}
                whileTap={{ scale: 0.88 }}
              >
                UNO!
              </motion.button>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* ===== Your hand ===== */}
      <div id="my-player-area" className="my-area">
        <PlayerHand
          cards={privateState.hand}
          isMyTurn={amICurrentPlayer && isPlaying}
          playableCardIds={privateState.playableCardIds}
          onPlayCard={handlePlayCard}
        />
      </div>

      {/* Floating Reactions */}
      {activeReactions.map((reaction) => (
        <FloatingReaction
          key={reaction.id}
          id={reaction.id}
          emoji={reaction.emoji}
          playerName={reaction.playerName}
          isLocalPlayer={reaction.playerName === me?.name}
          onComplete={handleReactionComplete}
        />
      ))}

      {/* ===== Overlays ===== */}
      <AnimatePresence>
        {splashColor && (
          <motion.div
            className="color-splash-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
          >
            <motion.div
              className="color-splash-bg"
              style={{ background: `radial-gradient(circle, ${COLOR_HEX[splashColor] || '#fff'} 0%, transparent 65%)` }}
              initial={{ scale: 0 }}
              animate={{ scale: 1.5 }}
              transition={{ duration: 0.8, ease: 'easeOut' }}
            />
            <motion.h2
              className="color-splash-text"
              style={{ color: COLOR_HEX[splashColor] || '#fff' }}
              initial={{ scale: 0.6, y: 30, rotate: -8 }}
              animate={{ scale: 1, y: 0, rotate: -4 }}
              exit={{ scale: 1.1, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 300, damping: 16 }}
            >
              {splashColor}!
            </motion.h2>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showUnoCelebration && (
          <motion.div
            className="uno-burst"
            initial={{ scale: 0, opacity: 0, rotate: -25 }}
            animate={{ scale: 1, opacity: 1, rotate: -8 }}
            exit={{ scale: 1.5, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 14 }}
          >
            <span className="uno-burst-text">UNO!</span>
          </motion.div>
        )}
        {unoWarningMessage && (
          <motion.div
            className="uno-warning"
            role="status"
            initial={{ y: -80, opacity: 0, x: '-50%' }}
            animate={{ y: 0, opacity: 1, x: '-50%' }}
            exit={{ y: -80, opacity: 0, x: '-50%' }}
          >
            ⚠️ {unoWarningMessage}
          </motion.div>
        )}
      </AnimatePresence>

      <ColorPicker
        isOpen={showColorPicker}
        onSelect={handleColorSelected}
        onClose={handleColorPickerClose}
      />

      {/* Shockwave pulse */}
      <AnimatePresence>
        {victoryPhase === 'pulse' && (
          <motion.div
            className="shockwave-pulse"
            initial={{ scale: 0, opacity: 1 }}
            animate={{ scale: 4, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.8, ease: 'easeOut' }}
          />
        )}
      </AnimatePresence>

      {/* Confetti in the four card colours */}
      {(victoryPhase === 'confetti' || victoryPhase === 'celebration') && (
        <div className="confetti-container" aria-hidden="true">
          {Array.from({ length: prefersReducedMotion ? 12 : 50 }).map((_, i) => {
            const colors = [CARD_HEX.red, CARD_HEX.blue, CARD_HEX.green, CARD_HEX.yellow];
            return (
              <div
                key={i}
                className={`confetti-piece ${i % 3 === 0 ? 'card-shape' : ''}`}
                style={{
                  '--confetti-color': colors[i % colors.length],
                  left: `${Math.random() * 100}%`,
                  animationDelay: `${Math.random() * 2}s`,
                  animationDuration: `${2 + Math.random() * 2}s`
                } as React.CSSProperties}
              />
            );
          })}
        </div>
      )}

      {/* Winner overlay */}
      <AnimatePresence>
        {victoryPhase === 'celebration' && (
          <motion.div
            className="winner-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5 }}
          >
            <div className="fireworks-container" aria-hidden="true">
              <div className="firework" />
              <div className="firework" />
              <div className="firework" />
            </div>

            <motion.h1
              className="winner-title text-outline"
              initial={{ scale: 0.5, rotate: -10 }}
              animate={{ scale: 1, rotate: -4 }}
              transition={{ type: 'spring', stiffness: 260, damping: 12 }}
            >
              {iWon ? 'You win!' : 'Game over'}
            </motion.h1>

            {/* Winner on a podium of cards */}
            <motion.div
              className="podium"
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.25, type: 'spring', stiffness: 200, damping: 18 }}
            >
              <span className="podium-crown" aria-hidden="true">👑</span>
              <span
                className="podium-avatar"
                style={{ '--seat-color': seatColor(winnerIndex) } as React.CSSProperties}
              >
                {(publicState.winner ?? '?').charAt(0).toUpperCase()}
              </span>
              <span className="podium-stack" aria-hidden="true">
                <span /><span /><span />
              </span>
              <span className="podium-name">{iWon ? 'You' : publicState.winner}</span>
            </motion.div>

            <div className="winner-actions">
              <button type="button" className="btn btn-primary btn-lg" onClick={handleReturnToLobby} disabled={wantsToReturn}>
                {wantsToReturn ? 'Waiting for host…' : 'Play again'}
              </button>
              <button type="button" className="btn btn-ghost btn-lg" onClick={handleLeaveHome}>
                Leave
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Kicked out */}
      <BottomSheet open={!!kickoutReason} title="Disconnected">
        <p className="sheet-text">{kickoutReason}</p>
        <button
          type="button"
          className="btn btn-primary btn-lg btn-block"
          onClick={() => {
            setKickoutReason(null);
            navigate('/');
          }}
        >
          Back to home
        </button>
      </BottomSheet>

      {/* Leave confirmation */}
      <BottomSheet open={showLeaveConfirm} title="Leave the game?" onClose={() => setShowLeaveConfirm(false)}>
        <p className="sheet-text">Your cards go back into the deck. If only one player is left, they win.</p>
        <div className="sheet-actions">
          <button type="button" className="btn btn-paper btn-lg" onClick={() => setShowLeaveConfirm(false)}>
            Stay
          </button>
          <button
            type="button"
            className="btn btn-red btn-lg"
            onClick={() => {
              setShowLeaveConfirm(false);
              sessionStorage.removeItem('uno_room_id');
              wsService.sendAction('LEAVE_ROOM');
            }}
          >
            Leave
          </button>
        </div>
      </BottomSheet>
    </div>
  );
}
