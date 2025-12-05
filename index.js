const express = require("express");
const http = require("http");
const WebSocket = require("ws");
const { v4: uuidv4 } = require("uuid");
const path = require("path");

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

// Serve static files (e.g., index.html, app.js, style.css, sprites)
app.use(express.static(path.join(__dirname, "public")));

const players = {};
const arrows = [];
const towerHP = { left: 150, right: 150 };
const towers = {
  left: { x: 20, y: 150, direction: 1, speed: 1 },
  right: { x: 360, y: 150, direction: 1, speed: 1 },
};

//gamestate variable
const gameState = {
  isActive: true,
  winner: null,
};

// Add automated shield characters that move up and down
const shields = [
  { id: "shield-left", x: 50, y: 150, direction: { y: 40 } },
  { id: "shield-right", x: 350, y: 150, direction: { y: 60 } },
  { id: "shield-left", x: 180, y: 150, direction: { y: 10 } },
  { id: "shield-right", x: 220, y: 150, direction: { y: 1 } },
];

wss.on("connection", (ws) => {
  const id = uuidv4();
  // Determine the side for this player based on a simple balancing algorithm
  const leftSidePlayers = Object.values(players).filter(
    (p) => p.x < 200
  ).length;
  const rightSidePlayers = Object.values(players).filter(
    (p) => p.x >= 200
  ).length;
  const initialX = leftSidePlayers <= rightSidePlayers ? 100 : 300;

  // Initialize player with y position and aiming angle
  players[id] = {
    id,
    ws,
    x: initialX,
    y: 150,
    role: "arrow",
    stunned: false,
    aimAngle: initialX < 200 ? 0 : Math.PI, // Initial aim direction depends on side
  };

  console.log(
    `Player ${id} connected. Total players: ${Object.keys(players).length}`
  );

  ws.send(JSON.stringify({ type: "playerId", id }));

  ws.on("message", (msg) => {
    try {
      const data = JSON.parse(msg);
      const player = players[id];
      if (!player) return;

      // Determine player's side boundary
      const isLeftSide = player.x < 200;
      const minX = isLeftSide ? 10 : 200;
      const maxX = isLeftSide ? 190 : 390;

      switch (data.type) {
        //restart game cases
        case "restartGame":
          if (!gameState.isActive) {
            // Reset game
            towerHP.left = 150;
            towerHP.right = 150;
            arrows.length = 0; // Clear all arrows
            gameState.isActive = true;
            gameState.winner = null;

            // Broadcast game restart to all players
            const restartMsg = JSON.stringify({
              type: "gameRestart",
            });

            for (const pid in players) {
              if (players[pid].ws.readyState === WebSocket.OPEN) {
                players[pid].ws.send(restartMsg);
                players[pid].stunned = false;
              }
            }
          }
          break;

        case "move":
          // Constrain player position within their side of the field
          player.x = Math.max(minX, Math.min(maxX, data.x));
          player.y = Math.max(40, Math.min(260, data.y)); // Allow vertical movement
          break;
        case "aim":
          // Update player's aiming angle
          player.aimAngle = data.angle;
          break;
        case "shoot":
          if (player.role === "arrow" && !player.stunned) {
            // Calculate arrow velocity based on aim angle
            const velocity = {
              x: Math.cos(player.aimAngle) * 5,
              y: Math.sin(player.aimAngle) * 5,
            };

            arrows.push({
              x: player.x,
              y: player.y,
              velocity: velocity,
              angle: player.aimAngle,
              shooterId: id,
            });
          }
          break;
      }
    } catch (e) {
      console.error("Error processing message:", e);
    }
  });

  ws.on("close", () => {
    console.log(`Player ${id} disconnected`);
    delete players[id];
  });
});

// Game update loop
setInterval(() => {
  // Check for game over condition
  if (towerHP.left <= 0 || towerHP.right <= 0) {
    // Set game state
    gameState.isActive = false;
    gameState.winner = towerHP.left <= 0 ? "right" : "left";

    // Reset game
    // towerHP.left = 150;
    // towerHP.right = 150;
    // arrows.length = 0; // Clear all arrows

    // Broadcast game reset
    const resetMsg = JSON.stringify({
      type: "gameOver",
      winner: gameState.winner,
    });

    for (const pid in players) {
      if (players[pid].ws.readyState === WebSocket.OPEN) {
        players[pid].ws.send(resetMsg);
        players[pid].stunned = false;
      }
    }
  }

  // Move shields up and down
  for (const shield of shields) {
    shield.y += shield.direction.y * 2;

    // Bounce shields off the top and bottom boundaries
    if (shield.y <= 40) {
      shield.y = 40;
      shield.direction.y = 1;
    } else if (shield.y >= 260) {
      shield.y = 260;
      shield.direction.y = -1;
    }
  }

  //  Move towers up and down
  towers.left.y += towers.left.direction * towers.left.speed;
  towers.right.y += towers.right.direction * towers.right.speed;

  // Bounce towers off the top and bottom boundaries
  if (towers.left.y <= 80) {
    towers.left.y = 80;
    towers.left.direction = 1;
  } else if (towers.left.y >= 220) {
    towers.left.y = 220;
    towers.left.direction = -1;
  }

  if (towers.right.y <= 80) {
    towers.right.y = 80;
    towers.right.direction = 1;
  } else if (towers.right.y >= 220) {
    towers.right.y = 220;
    towers.right.direction = -1;
  }

  // Move arrows
  for (let i = arrows.length - 1; i >= 0; i--) {
    const arrow = arrows[i];
    arrow.x += arrow.velocity.x;
    arrow.y += arrow.velocity.y;

    // Check for out of bounds
    if (arrow.x < 0 || arrow.x > 400 || arrow.y < 0 || arrow.y > 300) {
      arrows.splice(i, 1);
      continue;
    }

    // Check for collisions with players
    let collided = false;
    for (const pid in players) {
      const p = players[pid];
      if (
        p.id !== arrow.shooterId &&
        !p.stunned &&
        Math.abs(p.x - arrow.x) < 20 &&
        Math.abs(p.y - arrow.y) < 20
      ) {
        p.stunned = true;
        if (p.ws.readyState === WebSocket.OPEN) {
          p.ws.send(JSON.stringify({ type: "stunned", target: p.id }));
        }
        setTimeout(() => {
          if (players[pid]) {
            players[pid].stunned = false;
          }
        }, 2000);
        arrows.splice(i, 1);
        collided = true;
        break;
      }
    }
    if (collided) continue;

    // Check for collisions with shields
    for (const s of shields) {
      if (Math.abs(s.x - arrow.x) < 20 && Math.abs(s.y - arrow.y) < 20) {
        arrows.splice(i, 1);
        collided = true;
        break;
      }
    }
    if (collided) continue;

    // Check for tower hits
    if (
      arrow.x <= towers.left.x + 20 &&
      Math.abs(arrow.y - towers.left.y) < 40
    ) {
      towerHP.left = Math.max(0, towerHP.left - 5);
      arrows.splice(i, 1);
    } else if (
      arrow.x >= towers.right.x - 20 &&
      Math.abs(arrow.y - towers.right.y) < 40
    ) {
      towerHP.right = Math.max(0, towerHP.right - 5);
      arrows.splice(i, 1);
    }
  }

  // Broadcast game state
  const state = {
    type: "updateState",
    players: Object.fromEntries(
      Object.entries(players).map(([id, p]) => [
        id,
        {
          x: p.x,
          y: p.y,
          role: p.role,
          stunned: p.stunned,
          aimAngle: p.aimAngle,
        },
      ])
    ),
    shields,
    arrows,
    towerHP,
    towers, // Add the towers to the game state
  };

  const stateJson = JSON.stringify(state);
  for (const pid in players) {
    const ws = players[pid].ws;
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(stateJson);
    }
  }
}, 1000 / 45); // 30 FPS update

const PORT = process.env.PORT || 8080;
server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
