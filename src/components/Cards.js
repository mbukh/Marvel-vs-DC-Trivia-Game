import "../style/Cards.css";
import { arrow } from "../assets/images/";
import {
    createRef,
    memo,
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";
// https://github.com/3DJakob/react-tinder-card-demo/blob/master/src/examples/Advanced.js
import TinderCard from "react-tinder-card";

const WELCOME_INDEX = -1;
const PREVENT_SWIPE = ["up", "down"];

// TinderCard adds new listeners on every render, which resets a drag in progress.
// Memo and stable props keep score updates from re-rendering the cards.
const SwipeCard = memo(function SwipeCard({
    cardRef,
    index,
    className,
    character,
    canSwipe,
    isSwiped,
    onSwipe,
    onLeftScreen,
}) {
    // TinderCard only counts fast flicks. Also accept a card dragged far
    // to the side and released slowly
    const handleDragStart = (e) => {
        // Left button or a single finger only
        if (!canSwipe || e.button || e.touches?.length > 1) return;
        const { clientX, clientY } = e.touches ? e.touches[0] : e;
        const minDistance = e.currentTarget.offsetWidth / 3;
        const moveEvent = e.touches ? "touchmove" : "mousemove";
        let last = { x: clientX, y: clientY, time: e.timeStamp };
        let isVerticalFlick = false;
        const handleMove = (e) => {
            const { clientX: x, clientY: y } = e.touches ? e.touches[0] : e;
            const moveX = Math.abs(x - last.x);
            const moveY = Math.abs(y - last.y);
            // Same speed limit as TinderCard, 0.5 px/ms
            isVerticalFlick =
                moveY > moveX && moveY > 0.5 * (e.timeStamp - last.time);
            last = { x, y, time: e.timeStamp };
        };
        // A right-click may never send its mouseup, so contextmenu cancels too
        const events = e.touches
            ? ["touchend", "touchcancel"]
            : ["mouseup", "contextmenu"];
        const handleRelease = (e) => {
            window.removeEventListener(moveEvent, handleMove);
            events.forEach((ev) =>
                window.removeEventListener(ev, handleRelease)
            );
            if (e.type === "touchcancel" || e.type === "contextmenu") return;
            // TinderCard re-centres the card when any finger lifts
            if (e.touches?.length || isVerticalFlick) return;
            const end = e.changedTouches ? e.changedTouches[0] : e;
            const dx = end.clientX - clientX;
            const dy = end.clientY - clientY;
            // Let TinderCard handle the release first
            setTimeout(() => {
                if (isSwiped(index)) return;
                // Too short or too diagonal
                if (Math.abs(dx) < minDistance) return;
                if (Math.abs(dx) < Math.abs(dy) * 2) return;
                cardRef.current?.swipe(dx > 0 ? "right" : "left");
            });
        };
        window.addEventListener(moveEvent, handleMove);
        events.forEach((ev) => window.addEventListener(ev, handleRelease));
    };

    return (
        <TinderCard
            ref={cardRef}
            className={className}
            onSwipe={() => onSwipe(index)}
            onCardLeftScreen={(dir) => onLeftScreen(dir, index)}
            flickOnSwipe={canSwipe}
            preventSwipe={PREVENT_SWIPE}
        >
            <div onMouseDown={handleDragStart} onTouchStart={handleDragStart}>
                {character ? (
                    <div
                        className="card"
                        style={{
                            backgroundImage: "url(" + character.images.lg + ")",
                        }}
                    >
                        <h3>{character.name}</h3>
                    </div>
                ) : (
                    <WelcomeCard />
                )}
            </div>
        </TinderCard>
    );
});

const getTopCard = (characters, swipedCards) => {
    let topCard = characters.length - 1;
    while (swipedCards.includes(topCard)) topCard--;
    return topCard;
};

function WelcomeCard() {
    return (
        <div className="card welcome">
            <p>This card is here to welcome you to the game.</p>
            <p>
                Can you guess whether the character on the card is a superhero
                or supervillain from Marvel or DC comics?
            </p>
            <p>Don't you dare fail!</p>
            <h3>
                Swipe or Press
                <span
                    className="arrow left"
                    style={{ backgroundImage: `url(${arrow})` }}
                ></span>
                <span
                    className="arrow right"
                    style={{ backgroundImage: `url(${arrow})` }}
                ></span>
            </h3>
        </div>
    );
}

function Cards({
    characters,
    sides,
    addPoint,
    finishGame,
    setFinishGame,
    roundCount,
}) {
    const [swipedCards, setSwipedCards] = useState([]);
    // Same list, readable from handlers before the next render
    const swipedCardsRef = useRef(swipedCards);
    const answerRefs = useRef([]);
    const childRefs = useMemo(
        () => [...Array(characters.length)].map((i) => createRef()),
        [characters]
    );
    const welcomeCardRef = useRef(null);

    const isSwiped = useCallback(
        (index) => swipedCardsRef.current.includes(index),
        []
    );

    const swiped = useCallback((index) => {
        if (swipedCardsRef.current.includes(index)) return;
        swipedCardsRef.current = [...swipedCardsRef.current, index];
        setSwipedCards(swipedCardsRef.current);
    }, []);

    const outOfFrame = useCallback(
        (direction, index) => {
            const cardPlayed = answerRefs.current[index] !== undefined;
            if (index === WELCOME_INDEX || cardPlayed) return;
            const cardPublisher = characters[index].biography.publisher;
            const correctAnswer = cardPublisher.includes(sides[direction]);
            answerRefs.current[index] = correctAnswer.toString();
            if (correctAnswer) addPoint();
            // Cards can leave in any order, so wait for all of them
            if (characters.every((_, i) => answerRefs.current[i] !== undefined))
                setFinishGame(true);
        },
        [characters, sides, addPoint, setFinishGame]
    );

    // New round
    useEffect(() => {
        const keydownHandler = (e) => {
            const direction =
                e.keyCode === 37 ? "left" : e.keyCode === 39 ? "right" : false;
            // A held key must not throw away the whole deck
            if (!direction || e.repeat) return;
            if (welcomeCardRef.current && !isSwiped(WELCOME_INDEX)) {
                welcomeCardRef.current.swipe(direction);
                return;
            }
            const topCard = getTopCard(characters, swipedCardsRef.current);
            if (topCard >= 0) childRefs[topCard].current.swipe(direction);
        };
        document.addEventListener("keydown", keydownHandler);
        // Remove event before next level
        return () => document.removeEventListener("keydown", keydownHandler);
    }, [characters, childRefs, isSwiped]);

    // Finish Game routine
    useEffect(() => {
        if (!finishGame) return;
        const alignCardForSummary = (card, index) => {
            const id = Number(card.className.match(/\d+/)[0]);
            const character = characters.find((ch) => ch.id === id);
            const randomHOffsetWithinScreen =
                -card.offsetWidth / 2.5 +
                (window.innerWidth / 4 + card.offsetWidth / 10) *
                    (1 - index / characters.length);
            const verticalOffsetWithinUI =
                -card.offsetHeight / 3.5 +
                ((index / 2) * card.offsetHeight) / 3.7;
            card.style = "";
            character.biography.publisher.includes(sides.right)
                ? (card.style.left = `${randomHOffsetWithinScreen}px`)
                : (card.style.right = `${randomHOffsetWithinScreen}px`);
            card.style.opacity = 0;
            card.style.scale = 0.5;
            card.style.top = `${verticalOffsetWithinUI}px`;
            card.classList.add(answerRefs.current[index]);
            setTimeout(() => (card.style.opacity = 1), 1000);
        };
        // Manipulation DOM styles
        const cards = document.querySelectorAll(".swipe:not(.welcome)");
        cards.forEach((card, index) =>
            setTimeout(() => alignCardForSummary(card, index), 500)
        );
        childRefs.forEach((ref) =>
            setTimeout(async () => await ref.current.restoreCard(), 1500)
        );
    }, [finishGame, characters, childRefs, sides, answerRefs]);

    const topCard = getTopCard(characters, swipedCards);

    // A card on its way out can't be grabbed again
    const outClass = (index) =>
        !finishGame && swipedCards.includes(index) ? " out" : "";

    return (
        <div className="Card_container">
            {characters.map((character, index) => (
                <SwipeCard
                    key={character.id}
                    cardRef={childRefs[index]}
                    index={index}
                    className={`swipe ch${character.id}${outClass(index)}`}
                    character={character}
                    canSwipe={!finishGame && index === topCard}
                    isSwiped={isSwiped}
                    onSwipe={swiped}
                    onLeftScreen={outOfFrame}
                />
            ))}

            {roundCount === 1 && (
                <SwipeCard
                    key="welcome"
                    cardRef={welcomeCardRef}
                    index={WELCOME_INDEX}
                    className={`swipe welcome${outClass(WELCOME_INDEX)}`}
                    canSwipe
                    isSwiped={isSwiped}
                    onSwipe={swiped}
                    onLeftScreen={outOfFrame}
                />
            )}
        </div>
    );
}

export default Cards;
