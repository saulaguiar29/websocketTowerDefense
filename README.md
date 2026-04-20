# Tower Defense Archery Game

A real-time multiplayer tower defense game where players shoot arrows to defend their tower while attacking the opponent's tower.

## Game Overview

This is a 2D multiplayer tower defense game built with WebSockets where players control archers to defend their towers and attack the opposing team's tower. The game features:

- Real-time multiplayer gameplay
- Mobile and desktop support with optimized controls
- Defensive shields that move to block incoming arrows
- Player stunning mechanics
- Tower health management
- Side-based team gameplay

## Technology Stack

- **Frontend**: Vue.js, HTML, CSS
- **Backend**: Node.js, Express.js
- **Real-time Communication**: WebSockets (ws)
- **Server**: HTTP server with Express
- **Development**: JavaScript ES6+

## Game Mechanics

### Players

- Players are assigned to either left or right side based on team balance
- Players can move within their side of the field
- Players can aim and shoot arrows at the opposing team and tower
- If hit by an arrow, players are temporarily stunned

### Towers

- Each side has a tower with 150 HP
- Towers move up and down to increase difficulty
- When a tower's HP reaches 0, the game ends and the opposing team wins

### Shields

- Automated shields move up and down to block incoming arrows
- Shields protect both players and towers

### Controls

- **Desktop**: Arrow keys/WASD for movement, mouse for aiming, click/spacebar to shoot
- **Mobile**: Left joystick for movement, right joystick for aiming, fire button to shoot

## Data Model

### Player

- **id**: Unique identifier
- **x, y**: Position coordinates
- **role**: Player role ("arrow")
- **stunned**: Whether player is currently stunned
- **aimAngle**: Current aiming direction

### Shield

- **id**: Unique identifier
- **x, y**: Position coordinates
- **direction**: Movement direction parameters

### Arrow

- **x, y**: Position coordinates
- **velocity**: Movement speed and direction
- **angle**: Arrow rotation angle
- **shooterId**: ID of player who shot the arrow

### Tower

- **x, y**: Position coordinates
- **direction**: Movement direction
- **speed**: Movement speed
- **HP**: Health points (max 150)

## WebSocket Events

### Client to Server

| Event         | Description                          |
| ------------- | ------------------------------------ |
| `move`        | Update player position               |
| `aim`         | Change aiming direction              |
| `shoot`       | Fire an arrow                        |
| `restartGame` | Request game restart after game over |

### Server to Client

| Event         | Description                          |
| ------------- | ------------------------------------ |
| `playerId`    | Assigns unique ID to new player      |
| `updateState` | Regular game state update            |
| `stunned`     | Notifies player they've been stunned |
| `gameOver`    | Game end with winner information     |
| `gameRestart` | Game has been restarted              |

## Game Loop

The server maintains a 60 FPS game loop that:

1. Updates shield and tower positions
2. Processes arrow movement and collisions
3. Checks for game-ending conditions
4. Broadcasts the current game state to all players

## Mobile Controls

The game automatically detects mobile devices and displays touch controls:

- Left joystick for player movement
- Right joystick for aiming
- Fire button for shooting arrows

## Deployment

https://monkeypong.onrender.com

![Monkeypong](./Monkeypong.png)
