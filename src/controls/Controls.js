export class Controls {
  constructor(container, video, icons, config = {}) {
    this.container = container;
    this.video = video;
    this.icons = icons || {};
    this.isPlaying = false;
    this.onQualityChange = null;
    this.element = this.createControls(config);
    this.config = this.mergeConfig(config);
  }

  mergeConfig(config) {
    const defaults = {
      layout: 'default', // 'default', 'minimal', 'custom'
      showProgress: true,
      showVolume: true,
      showTime: true,
      showQuality: true,
      showFullscreen: true,
      autoHideDelay: 2000,
      hideOnPause: false,
      customClasses: {},
      callbacks: {
        onPlay: null,
        onPause: null,
        onVolumeChange: null,
        onSeek: null,
        onQualityChange: null,
        onFullscreenToggle: null
      }
    };

    // Ensure config is always an object
    const safeConfig = typeof config === 'object' && config !== null ? config : {};
    
    return { ...defaults, ...safeConfig };
  }

  createControls(config = {}) {
    const controls = document.createElement("div");
    controls.className = "video-controls";
    
    // Apply custom classes if provided (safe check)
    const customClasses = config.customClasses || {};
    Object.entries(customClasses).forEach(([className, value]) => {
      controls.classList.add(className);
    });

    // Progress bar (optional)
    if ((config.showProgress !== false)) {
      const progressBar = document.createElement("div");
      progressBar.className = "progress-bar";

      const buffered = document.createElement("div");
      buffered.className = "buffered";

      const progress = document.createElement("div");
      progress.className = "progress";

      progressBar.appendChild(buffered);
      progressBar.appendChild(progress);

      controls.appendChild(progressBar);
    } else {
      // Hide the container if showProgress is false (for layout consistency)
      controls.style.display = 'none';
    }

    // Controls row
    const controlsRow = document.createElement("div");
    controlsRow.className = "controls-row";

    // Left controls container
    const leftControls = document.createElement("div");
    leftControls.className = "left-controls";

    // Play/Pause button
    if ((config.showPlay !== false)) {
      const playButton = this.createControlButton(
        'play-pause', 
        config.showPlay, 
        this.icons.play || "",
        this.icons.pause || ""
      );
      leftControls.appendChild(playButton);
    }

    // Volume container (optional)
    if ((config.showVolume !== false)) {
      const volumeContainer = document.createElement("div");
      volumeContainer.className = "volume-container";

      const volumeButton = this.createControlButton(
        'volume', 
        config.showVolume, 
        this.icons.volume || ""
      );

      const volumeSlider = document.createElement("div");
      volumeSlider.className = "volume-slider";

      const volumeLevel = document.createElement("div");
      volumeLevel.className = "volume-level";

      volumeSlider.appendChild(volumeLevel);
      volumeContainer.appendChild(volumeButton);
      volumeContainer.appendChild(volumeSlider);

      leftControls.appendChild(volumeContainer);
    }

    // Time display (optional)
    if ((config.showTime !== false)) {
      const timeDisplay = document.createElement("div");
      timeDisplay.className = "time-display";
      timeDisplay.textContent = "0:00 / 0:00";
      leftControls.appendChild(timeDisplay);
    }

    // Right controls container
    const rightControls = document.createElement("div");
    rightControls.className = "right-controls";

    // Quality selector (optional)
    if ((config.showQuality !== false)) {
      const qualityContainer = this.createQualitySelector(config);
      rightControls.appendChild(qualityContainer);
    }

    // Fullscreen button (optional)
    if ((config.showFullscreen !== false)) {
      const fullscreenButton = this.createControlButton(
        'fullscreen', 
        config.showFullscreen, 
        this.icons.fullscreen || ""
      );
      rightControls.appendChild(fullscreenButton);
    }

    // Assemble controls
    controlsRow.appendChild(leftControls);
    controlsRow.appendChild(rightControls);
    controls.appendChild(controlsRow);

    return controls;
  }

  createControlButton(className, show = true, defaultIcon = "", alternateIcon = "") {
    const button = document.createElement("button");
    button.className = `control-button ${className}`;
    
    if (show) {
      button.innerHTML = defaultIcon || "";
    } else {
      // Create invisible placeholder for layout consistency
      button.style.visibility = 'hidden';
    }

    return button;
  }

  createQualitySelector(config) {
    const qualityContainer = document.createElement("div");
    qualityContainer.className = "quality-container";

    const qualityButton = this.createControlButton(
      'quality-button', 
      config.showQuality, 
      `${this.icons.quality || ""}<span>Auto</span>`
    );

    const qualityMenu = document.createElement("div");
    qualityMenu.className = "quality-menu";

    qualityContainer.appendChild(qualityButton);
    qualityContainer.appendChild(qualityMenu);

    // Add click handler for quality button
    qualityButton.addEventListener("click", (e) => {
      e.stopPropagation();
      qualityContainer.classList.toggle("active");
    });

    return qualityContainer;
  }

  setupControlsVisibility() {
    let mouseMovementTimer;

    // Show/hide controls on hover
    this.container.addEventListener("mouseenter", () => {
      this.container.classList.remove("controls-hidden");
    });

    this.container.addEventListener("mouseleave", () => {
      if (this.isPlaying && !this.config.hideOnPause) {
        this.container.classList.add("controls-hidden");
      }
    });

    // Keep controls visible while interacting with them
    this.element.addEventListener("mouseenter", () => {
      this.container.classList.remove("controls-hidden");
    });

    // Show controls on mouse move
    this.container.addEventListener("mousemove", () => {
      this.container.classList.remove("controls-hidden");
      clearTimeout(mouseMovementTimer);
      if (this.isPlaying && !this.config.hideOnPause) {
        mouseMovementTimer = setTimeout(() => {
          if (!this.container.matches(":hover")) {
            this.container.classList.add("controls-hidden");
          }
        }, this.config.autoHideDelay);
      }
    });
  }

  updatePlayState(isPlaying) {
    this.isPlaying = isPlaying;
    
    // Find play button - handle both old and new structure
    const playButton = this.element.querySelector(".play-pause");
    if (playButton && this.config.showPlay !== false) {
      playButton.innerHTML = isPlaying ? this.icons.pause : this.icons.play;
    }

    if (isPlaying && !this.config.hideOnPause) {
      setTimeout(() => {
        if (this.isPlaying && !this.container.matches(":hover")) {
          this.container.classList.add("controls-hidden");
        }
      }, this.config.autoHideDelay);
    } else {
      this.container.classList.remove("controls-hidden");
    }

    // Trigger custom callback if provided
    if (isPlaying && this.config.callbacks.onPlay) {
      this.config.callbacks.onPlay();
    } else if (!isPlaying && this.config.callbacks.onPause) {
      this.config.callbacks.onPause();
    }
  }

  updateProgress(currentTime, duration) {
    if (!this.element || !this.config.showProgress) return;
    
    const progress = this.element.querySelector(".progress");
    const timeDisplay = this.element.querySelector(".time-display");
    
    // Only show time display if configured
    if (timeDisplay && this.config.showTime !== false) {
      const percent = duration > 0 ? (currentTime / duration) * 100 : 0;
      progress.style.width = `${percent}%`;
      timeDisplay.textContent = `${this.formatTime(currentTime)} / ${this.config.showTime ? this.formatTime(duration) : ''}`;
    } else {
      const percent = duration > 0 ? (currentTime / duration) * 100 : 0;
      progress.style.width = `${percent}%`;
    }

    // Trigger custom callback if provided
    if (this.config.callbacks.onSeek) {
      this.config.callbacks.onSeek(currentTime, duration);
    }
  }

  updateBuffered(bufferedEnd, duration) {
    if (!this.element || !this.config.showProgress) return;
    
    const buffered = this.element.querySelector(".buffered");
    if (buffered && duration > 0) {
      const percent = (bufferedEnd / duration) * 100;
      buffered.style.width = `${percent}%`;
    }
  }

  updateQualityLevels(qualityData) {
    if (!this.element || !this.config.showQuality) return;
    
    const qualityMenu = this.element.querySelector(".quality-menu");
    const qualityButton = this.element.querySelector(".quality-button span");

    // Only show quality button if configured
    if (qualityButton && this.config.showQuality !== false) {
      // Clear existing menu items
      qualityMenu.innerHTML = "";

      // Add Auto quality option
      const autoItem = document.createElement("div");
      autoItem.className = "quality-menu-item" + (qualityData.autoMode ? " active" : "");
      autoItem.innerHTML = `${this.icons.check || ""}<span>Auto</span>`;
      autoItem.addEventListener("click", () => {
        if (this.onQualityChange) {
          this.onQualityChange(-1);
        }
      });
      qualityMenu.appendChild(autoItem);

      // Add available qualities
      if (qualityData.levels && Array.isArray(qualityData.levels)) {
        qualityData.levels.forEach(level => {
          const item = document.createElement("div");
          item.className = "quality-menu-item" + (qualityData.currentLevel === level.index && !qualityData.autoMode ? " active" : "");
          item.innerHTML = `${this.icons.check || ""}<span>${level.name}</span>`;
          item.addEventListener("click", () => {
            if (this.onQualityChange) {
              this.onQualityChange(level.index);
            }
          });
          qualityMenu.appendChild(item);
        });

        // Update quality button text
        if (qualityButton) {
          qualityButton.textContent = qualityData.autoMode ? "Auto" : qualityData.levels[qualityData.currentLevel]?.name || "Auto";
        }
      }
    }
  }

  /**
   * Customize control visibility at runtime
   */
  setControlVisibility(options) {
    const allowedControls = ['progress', 'volume', 'time', 'quality', 'fullscreen'];
    
    Object.entries(options).forEach(([control, show]) => {
      if (allowedControls.includes(control)) {
        this.config[`${control}Show`] = show;
        
        // Rebuild controls row to reflect changes
        const newElement = this.createControls(this.config);
        this.element.parentNode.replaceChild(newElement, this.element);
        this.element = newElement;
      }
    });
  }

  /**
   * Add custom event listener before internal handlers
   */
  addCustomEventListener(eventType, handler) {
    const existingHandler = this.config.callbacks[eventType];
    if (existingHandler && typeof existingHandler === 'function') {
      // Chain handlers: custom -> original
      const chained = (...args) => {
        handler(...args);
        existingHandler(...args);
      };
      this.config.callbacks[eventType] = chained;
    } else {
      this.config.callbacks[eventType] = handler;
    }
  }

  /**
   * Remove custom event listener
   */
  removeCustomEventListener(eventType, handler) {
    const existingHandler = this.config.callbacks[eventType];
    if (existingHandler && typeof existingHandler === 'function') {
      // Check if it's a chained handler
      if (existingHandler.toString().includes(handler.toString())) {
        this.config.callbacks[eventType] = handler;
      } else {
        delete this.config.callbacks[eventType];
      }
    }
  }

  /**
   * Get current configuration
   */
  getConfig() {
    return { ...this.config };
  }

  /**
   * Set custom CSS classes for specific elements
   */
  setCustomClasses(customClasses) {
    this.config.customClasses = { ...this.config.customClasses, ...customClasses };
    
    // Rebuild controls to apply new classes
    const newElement = this.createControls(this.config);
    this.element.parentNode.replaceChild(newElement, this.element);
    this.element = newElement;
  }

  /**
   * Format time in MM:SS format
   */
  formatTime(seconds) {
    if (!this.config.showTime) return '';
    
    const minutes = Math.floor(seconds / 60);
    seconds = Math.floor(seconds % 60);
    return `${minutes}:${seconds.toString().padStart(2, "0")}`;
  }
}
