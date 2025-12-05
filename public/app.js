const app = Vue.createApp({
  data() {
    return {
      socket: null,
      playerId: null,
      gameState: {
        players: {},
        shields: [],
        arrows: [],
        towerHP: { left: 150, right: 150 },
        towers: {
          left: { x: 20, y: 150 },
          right: { x: 360, y: 150 },
        },
      },
      gameOver: false,
      winner: null,
      //mobile stuff
      isMobile: false,
      touchControls: {
        joystick: {
          active: false,
          startX: 0,
          startY: 0,
          moveX: 0,
          moveY: 0,
          maxDistance: 50,
        },
        aimingJoystick: {
          active: false,
          startX: 0,
          startY: 0,
          moveX: 0,
          moveY: 0,
          maxDistance: 40,
          lastTapTime: 0,
          tapThreshold: 200, //tap and release to count as tap
        },
      },
      keys: {},
      aimPosition: { x: 0, y: 0 },
      arrowSprite: new Image(),
      shieldSprite: new Image(),
      towerSprite: new Image(),
      projectileSprite: new Image(),
    };
  },
  mounted() {
    //mobile controls are setup
    this.setupTouchControls();

    // Existing canvas is used
    const canvas = document.getElementById("gameCanvas");
    this.ctx = canvas.getContext("2d");

    // Load sprites
    this.arrowSprite.src = "sprites/arrow.png";
    this.shieldSprite.src = "sprites/shield.png";
    this.towerSprite.src = "sprites/tower.png";
    this.projectileSprite.src = "sprites/actualarrow.png";

    // WebSocket setup
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    this.socket = new WebSocket(`${protocol}//${window.location.host}`);

    //websocket message handler
    this.socket.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.type === "playerId") {
        this.playerId = data.id;
      } else if (data.type === "updateState") {
        //this.gameState = data;
        //interpolation renderX/renderY smooth movement
        const newPlayers = {};
        for (const id in data.players) {
          const incoming = data.players[id];
          const existing = this.gameState.players[id] || {};
          newPlayers[id] = {
            ...incoming,
            renderX: existing.renderX ?? incoming.x,
            renderY: existing.renderY ?? incoming.y,
          };
          this.gameState.players = newPlayers;
          this.gameState.shields = data.shields;
          this.gameState.arrows = data.arrows;
          this.gameState.towerHP = data.towerHP;
          this.gameState.towers = data.towers;
        }
      } else if (data.type === "stunned") {
        if (data.target === this.playerId) {
          console.log("You were stunned!");
        }
      } else if (data.type === "gameOver") {
        this.gameOver = true;
        this.winner = data.winner;
        console.log(`Game over! ${data.winner} side wins!`);
      } else if (data.type === "gameRestart") {
        this.gameOver = false;
        this.winner = null;
        console.log("Game restarted!");
      }
    };

    // Input events
    window.addEventListener("keydown", (e) => {
      this.keys[e.key] = true;
      // Prevent scrolling when using arrow keys
      if (
        ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(e.key)
      ) {
        e.preventDefault();
      }
    });

    window.addEventListener("keyup", (e) => {
      this.keys[e.key] = false;
    });

    // Mouse movement for aiming
    canvas.addEventListener("mousemove", (e) => {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      this.aimPosition = { x, y };

      if (
        this.playerId &&
        this.gameState.players[this.playerId] &&
        !this.gameState.players[this.playerId].stunned
      ) {
        // Calculate aim angle
        const player = this.gameState.players[this.playerId];
        const angle = Math.atan2(y - player.y, x - player.x);
        this.sendAim(angle);
      }
    });

    // Mouse click for shooting
    canvas.addEventListener("click", () => {
      if (
        this.playerId &&
        this.gameState.players[this.playerId] &&
        !this.gameState.players[this.playerId].stunned
      ) {
        this.sendShoot();
      }
    });

    requestAnimationFrame(this.gameLoop);
  },
  methods: {
    //mobile setup
    // Replace these methods in app.js

    setupTouchControls() {
      const moveJoystickArea = document.getElementById("moveJoystickArea");
      const aimJoystickArea = document.getElementById("aimJoystickArea");
      const moveJoystick = document.getElementById("moveJoystick");
      const aimJoystick = document.getElementById("aimJoystick");

      // Create a separate fire button for more reliable firing
      if (!document.getElementById("fireButton")) {
        const fireButton = document.createElement("div");
        fireButton.id = "fireButton";
        fireButton.className = "fire-button";
        fireButton.innerText = "FIRE";
        document.querySelector(".mobile-controls").appendChild(fireButton);
      }

      // Create aim line indicator if it doesn't exist
      if (!aimJoystickArea.querySelector(".aim-line")) {
        const aimLine = document.createElement("div");
        aimLine.className = "aim-line";
        aimJoystickArea.appendChild(aimLine);
      }

      // Check if device is mobile
      this.isMobile =
        /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
          navigator.userAgent
        );

      // Initialize touch controls data structure
      this.touchControls = {
        moveJoystick: {
          active: false,
          touchId: null, // Store touch identifier
          startX: 0,
          startY: 0,
          moveX: 0,
          moveY: 0,
          maxDistance: 40,
        },
        aimJoystick: {
          active: false,
          touchId: null, // Store touch identifier
          startX: 0,
          startY: 0,
          moveX: 0,
          moveY: 0,
          maxDistance: 40,
        },
      };

      // MOVE JOYSTICK - Multi-touch support
      moveJoystickArea.addEventListener("touchstart", (e) => {
        e.preventDefault();
        if (!this.touchControls.moveJoystick.active) {
          const touch = e.changedTouches[0];
          this.touchControls.moveJoystick.touchId = touch.identifier;
          this.handleMoveJoystickStart(touch, moveJoystickArea);
        }
      });

      document.addEventListener(
        "touchmove",
        (e) => {
          e.preventDefault();
          // Find our specific touch
          for (let i = 0; i < e.changedTouches.length; i++) {
            const touch = e.changedTouches[i];
            if (
              this.touchControls.moveJoystick.active &&
              touch.identifier === this.touchControls.moveJoystick.touchId
            ) {
              this.handleMoveJoystickMove(touch, moveJoystickArea);
              break;
            }
          }
        },
        { passive: false }
      );

      document.addEventListener("touchend", (e) => {
        // Find our specific touch
        for (let i = 0; i < e.changedTouches.length; i++) {
          const touch = e.changedTouches[i];
          if (touch.identifier === this.touchControls.moveJoystick.touchId) {
            this.handleMoveJoystickEnd();
            break;
          }
        }
      });

      // AIM JOYSTICK - Multi-touch support
      aimJoystickArea.addEventListener("touchstart", (e) => {
        e.preventDefault();
        if (!this.touchControls.aimJoystick.active) {
          const touch = e.changedTouches[0];
          this.touchControls.aimJoystick.touchId = touch.identifier;
          this.handleAimJoystickStart(touch, aimJoystickArea);
        }
      });

      document.addEventListener(
        "touchmove",
        (e) => {
          e.preventDefault();
          // Find our specific touch
          for (let i = 0; i < e.changedTouches.length; i++) {
            const touch = e.changedTouches[i];
            if (
              this.touchControls.aimJoystick.active &&
              touch.identifier === this.touchControls.aimJoystick.touchId
            ) {
              this.handleAimJoystickMove(touch, aimJoystickArea);
              break;
            }
          }
        },
        { passive: false }
      );

      document.addEventListener("touchend", (e) => {
        // Find our specific touch
        for (let i = 0; i < e.changedTouches.length; i++) {
          const touch = e.changedTouches[i];
          if (touch.identifier === this.touchControls.aimJoystick.touchId) {
            this.handleAimJoystickEnd();
            break;
          }
        }
      });

      // Separate fire button for more reliable firing
      const fireButton = document.getElementById("fireButton");
      fireButton.addEventListener("touchstart", (e) => {
        e.preventDefault();
        this.sendShoot();
        fireButton.classList.add("active");
      });

      fireButton.addEventListener("touchend", () => {
        fireButton.classList.remove("active");
      });

      // Mouse event handling for desktop testing
      moveJoystickArea.addEventListener("mousedown", (e) => {
        e.preventDefault();
        if (!this.touchControls.moveJoystick.active) {
          this.handleMoveJoystickStart(e, moveJoystickArea);

          const handleMouseMove = (e) => {
            this.handleMoveJoystickMove(e, moveJoystickArea);
          };

          const handleMouseUp = () => {
            this.handleMoveJoystickEnd();
            document.removeEventListener("mousemove", handleMouseMove);
            document.removeEventListener("mouseup", handleMouseUp);
          };

          document.addEventListener("mousemove", handleMouseMove);
          document.addEventListener("mouseup", handleMouseUp);
        }
      });

      aimJoystickArea.addEventListener("mousedown", (e) => {
        e.preventDefault();
        if (!this.touchControls.aimJoystick.active) {
          this.handleAimJoystickStart(e, aimJoystickArea);

          const handleMouseMove = (e) => {
            this.handleAimJoystickMove(e, aimJoystickArea);
          };

          const handleMouseUp = () => {
            this.handleAimJoystickEnd();
            document.removeEventListener("mousemove", handleMouseMove);
            document.removeEventListener("mouseup", handleMouseUp);
          };

          document.addEventListener("mousemove", handleMouseMove);
          document.addEventListener("mouseup", handleMouseUp);
        }
      });

      fireButton.addEventListener("mousedown", (e) => {
        e.preventDefault();
        this.sendShoot();
        fireButton.classList.add("active");
      });

      fireButton.addEventListener("mouseup", () => {
        fireButton.classList.remove("active");
      });

      // Make mobile controls visible
      document.querySelector(".mobile-controls").style.display = "flex";
    },

    handleMoveJoystickStart(event, joystickArea) {
      const rect = joystickArea.getBoundingClientRect();
      const joystick = document.getElementById("moveJoystick");

      this.touchControls.moveJoystick.active = true;
      this.touchControls.moveJoystick.startX = event.clientX - rect.left;
      this.touchControls.moveJoystick.startY = event.clientY - rect.top;

      // Reset joystick position to center first
      joystick.style.transform = `translate(-50%, -50%)`;
    },

    handleMoveJoystickMove(event, joystickArea) {
      if (!this.touchControls.moveJoystick.active) return;

      const rect = joystickArea.getBoundingClientRect();
      const joystick = document.getElementById("moveJoystick");
      const maxDist = this.touchControls.moveJoystick.maxDistance;

      // Calculate movement from center
      let moveX =
        event.clientX - rect.left - this.touchControls.moveJoystick.startX;
      let moveY =
        event.clientY - rect.top - this.touchControls.moveJoystick.startY;

      // Calculate distance from center
      const distance = Math.sqrt(moveX * moveX + moveY * moveY);

      // Limit to max distance
      if (distance > maxDist) {
        const ratio = maxDist / distance;
        moveX *= ratio;
        moveY *= ratio;
      }

      // Store movement values
      this.touchControls.moveJoystick.moveX = moveX;
      this.touchControls.moveJoystick.moveY = moveY;

      // Update joystick position visually (add to the default -50% offset)
      joystick.style.transform = `translate(calc(-50% + ${moveX}px), calc(-50% + ${moveY}px))`;

      // Move player based on joystick position
      if (
        this.playerId &&
        this.gameState.players[this.playerId] &&
        !this.gameState.players[this.playerId].stunned
      ) {
        const player = this.gameState.players[this.playerId];
        const moveSpeed = 4;

        // Scale joystick movement to game movement
        const normalizedX = (moveX / maxDist) * moveSpeed;
        const normalizedY = (moveY / maxDist) * moveSpeed;

        this.sendMove(player.x + normalizedX, player.y + normalizedY);
      }
    },

    handleMoveJoystickEnd() {
      if (!this.touchControls.moveJoystick.active) return;

      this.touchControls.moveJoystick.active = false;
      this.touchControls.moveJoystick.touchId = null;
      this.touchControls.moveJoystick.moveX = 0;
      this.touchControls.moveJoystick.moveY = 0;

      // Reset joystick position visually
      const joystick = document.getElementById("moveJoystick");
      joystick.style.transform = `translate(-50%, -50%)`;
    },

    handleAimJoystickStart(event, joystickArea) {
      const rect = joystickArea.getBoundingClientRect();
      const joystick = document.getElementById("aimJoystick");

      this.touchControls.aimJoystick.active = true;
      this.touchControls.aimJoystick.startX = event.clientX - rect.left;
      this.touchControls.aimJoystick.startY = event.clientY - rect.top;

      // Reset joystick position to center first
      joystick.style.transform = `translate(-50%, -50%)`;
    },

    handleAimJoystickMove(event, joystickArea) {
      if (!this.touchControls.aimJoystick.active) return;

      const rect = joystickArea.getBoundingClientRect();
      const joystick = document.getElementById("aimJoystick");
      const aimLine = joystickArea.querySelector(".aim-line");
      const maxDist = this.touchControls.aimJoystick.maxDistance;

      let moveX =
        event.clientX - rect.left - this.touchControls.aimJoystick.startX;
      let moveY =
        event.clientY - rect.top - this.touchControls.aimJoystick.startY;

      // Calculate distance from center
      const distance = Math.sqrt(moveX * moveX + moveY * moveY);

      // Limit to max distance
      if (distance > maxDist) {
        const ratio = maxDist / distance;
        moveX *= ratio;
        moveY *= ratio;
      }

      // Store movement values
      this.touchControls.aimJoystick.moveX = moveX;
      this.touchControls.aimJoystick.moveY = moveY;

      // Update joystick position visually (add to the default -50% offset)
      joystick.style.transform = `translate(calc(-50% + ${moveX}px), calc(-50% + ${moveY}px))`;

      // Calculate angle for aiming
      if (
        this.playerId &&
        this.gameState.players[this.playerId] &&
        !this.gameState.players[this.playerId].stunned
      ) {
        // Calculate angle from joystick displacement
        const angle = Math.atan2(moveY, moveX);

        // Update aim line rotation and make it visible
        aimLine.style.display = "block";
        aimLine.style.transform = `rotate(${angle}rad)`;

        // Send aim update to server
        this.sendAim(angle);
      }
    },

    handleAimJoystickEnd() {
      if (!this.touchControls.aimJoystick.active) return;

      this.touchControls.aimJoystick.active = false;
      this.touchControls.aimJoystick.touchId = null;
      this.touchControls.aimJoystick.moveX = 0;
      this.touchControls.aimJoystick.moveY = 0;

      // Reset joystick position visually
      const joystick = document.getElementById("aimJoystick");
      joystick.style.transform = `translate(-50%, -50%)`;
    },
    //interpolation lerp function
    lerp(a, b, t) {
      return a + (b - a) * t;
    },

    gameLoop() {
      if (!this.playerId || !this.gameState.players[this.playerId]) {
        requestAnimationFrame(this.gameLoop);
        return;
      }

      const player = this.gameState.players[this.playerId];
      const moveSpeed = 4;

      if (!player.stunned) {
        // Handle keyboard movement
        let moveX = 0;
        let moveY = 0;

        if (this.keys["ArrowLeft"] || this.keys["a"]) moveX -= moveSpeed;
        if (this.keys["ArrowRight"] || this.keys["d"]) moveX += moveSpeed;
        if (this.keys["ArrowUp"] || this.keys["w"]) moveY -= moveSpeed;
        if (this.keys["ArrowDown"] || this.keys["s"]) moveY += moveSpeed;

        if (moveX !== 0 || moveY !== 0) {
          this.sendMove(player.x + moveX, player.y + moveY);
        }

        // Shoot with spacebar
        if (this.keys[" "]) {
          this.sendShoot();
          this.keys[" "] = false; // prevent spamming
        }
      }

      //interpolation
      for (const id in this.gameState.players) {
        const p = this.gameState.players[id];
        p.renderX = this.lerp(p.renderX, p.x, 0.2);
        p.renderY = this.lerp(p.renderY, p.y, 0.2);
      } //smooth movement for players

      this.renderGame();
      requestAnimationFrame(this.gameLoop);
    },
    sendMove(x, y) {
      if (this.socket && this.socket.readyState === WebSocket.OPEN) {
        this.socket.send(JSON.stringify({ type: "move", x, y }));
      }
    },
    sendAim(angle) {
      if (this.socket && this.socket.readyState === WebSocket.OPEN) {
        this.socket.send(JSON.stringify({ type: "aim", angle }));
      }
    },
    sendShoot() {
      if (this.socket && this.socket.readyState === WebSocket.OPEN) {
        this.socket.send(JSON.stringify({ type: "shoot" }));
      }
    },

    restartGame() {
      if (this.socket && this.socket.readyState === WebSocket.OPEN) {
        this.socket.send(JSON.stringify({ type: "restartGame" }));
      }
    },

    renderGame() {
      const ctx = this.ctx;
      ctx.clearRect(0, 0, 400, 300);

      // Background
      ctx.fillStyle = "#dd6358";
      ctx.fillRect(0, 0, 400, 300);

      // Ground
      ctx.fillStyle = "#4caf50";
      ctx.fillRect(0, 270, 400, 30);

      // Middle line
      ctx.strokeStyle = "#90a4ae";
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(200, 0);
      ctx.lineTo(200, 300);
      ctx.stroke();
      ctx.setLineDash([]);

      // Draw towers
      if (this.gameState.towers) {
        ctx.drawImage(
          this.towerSprite,
          this.gameState.towers.left.x - 20,
          this.gameState.towers.left.y - 20,
          40,
          40
        );
        ctx.drawImage(
          this.towerSprite,
          this.gameState.towers.right.x - 20,
          this.gameState.towers.right.y - 20,
          40,
          40
        );
      } else {
        // Fallback to original positions if towers data isn't available
        ctx.drawImage(this.towerSprite, 0, 130, 40, 40);
        ctx.drawImage(this.towerSprite, 360, 130, 40, 40);
      }

      // Draw tower health bars
      ctx.fillStyle = "red";
      ctx.fillRect(10, 10, this.gameState.towerHP.left, 10);
      ctx.fillRect(
        390 - this.gameState.towerHP.right,
        10,
        this.gameState.towerHP.right,
        10
      );

      // Tower HP text
      ctx.fillStyle = "black";
      ctx.font = "12px Arial";
      ctx.fillText(`HP: ${this.gameState.towerHP.left}`, 10, 35);
      ctx.fillText(`HP: ${this.gameState.towerHP.right}`, 350, 35);

      // Draw shields
      for (const s of this.gameState.shields) {
        ctx.drawImage(this.shieldSprite, s.x - 16, s.y - 16, 32, 32);
      }

      // Draw players
      for (const id in this.gameState.players) {
        const p = this.gameState.players[id];
        const isCurrentPlayer = id === this.playerId;

        // Save context for rotation
        ctx.save();

        // Translate to player position
        //ctx.translate(p.x, p.y);
        ctx.translate(p.renderX, p.renderY); //interpolation

        // Rotate based on aim angle
        ctx.rotate(p.aimAngle);

        // Draw arrow monkey
        ctx.drawImage(this.arrowSprite, -16, -16, 32, 32);

        // Restore context
        ctx.restore();

        // Show stun effect
        if (p.stunned) {
          ctx.fillStyle = "rgba(255, 255, 0, 0.5)";
          ctx.beginPath();
          //ctx.arc(p.x, p.y, 20, 0, Math.PI * 2);
          ctx.arc(p.renderX, p.renderY, 20, 0, Math.PI * 2); //interpolation
          ctx.fill();
        }

        // Show aiming line for current player
        if (isCurrentPlayer && !p.stunned) {
          ctx.strokeStyle = "rgba(0, 0, 255, 0.7)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          //ctx.moveTo(p.x, p.y);
          ctx.moveTo(p.renderX, p.renderY); //interpolation
          const lineLength = 30;
          ctx.lineTo(
            p.x + Math.cos(p.aimAngle) * lineLength,
            p.y + Math.sin(p.aimAngle) * lineLength
          );
          ctx.stroke();

          // Show "YOU" label
          ctx.fillStyle = "blue";
          ctx.font = "10px Arial";
          ctx.fillText("YOU", p.x - 10, p.y - 20);
          ctx.fillText("YOU", p.renderX - 10, p.renderY - 20); // interpolation
        }
      }

      // Draw arrows
      for (const a of this.gameState.arrows) {
        // Rotate arrow based on movement direction
        ctx.save();
        ctx.translate(a.x, a.y);
        ctx.rotate(a.angle);
        ctx.drawImage(this.projectileSprite, -8, -8, 16, 16);
        ctx.restore();
      }
      if (this.gameOver) {
        // Semi-transparent overlay
        ctx.fillStyle = "rgba(0, 0, 0, 0.7)";
        ctx.fillRect(0, 0, 400, 300);

        // Winner text
        ctx.fillStyle = "white";
        ctx.font = "30px Arial";
        ctx.textAlign = "center";
        const winnerText =
          this.winner === "left" ? "Left Side Wins!" : "Right Side Wins!";
        ctx.fillText(winnerText, 200, 130);

        // Play again button
        ctx.fillStyle = "#00bcd4";
        ctx.fillRect(120, 170, 160, 40);
        ctx.fillStyle = "white";
        ctx.font = "20px Arial";
        ctx.fillText("Play Again", 200, 197);

        // Add click handler for the button if not already added
        if (!this.restartButtonAdded) {
          const canvas = document.getElementById("gameCanvas");
          canvas.addEventListener("click", (e) => {
            if (this.gameOver) {
              const rect = canvas.getBoundingClientRect();
              const x = e.clientX - rect.left;
              const y = e.clientY - rect.top;

              // Check if click is on the Play Again button
              if (x >= 120 && x <= 280 && y >= 170 && y <= 210) {
                this.restartGame();
              }
            }
          });
          this.restartButtonAdded = true;
        }
      }
    },
  },
});

app.mount("#app");
