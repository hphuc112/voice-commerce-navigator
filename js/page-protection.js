// Page Protection Utility
// Add this script to pages that require authentication

class PageProtection {
  constructor() {
    this.currentUser = this.getCurrentUser();
    this.init();
  }

  init() {
    // Check authentication status
    if (!this.isLoggedIn()) {
      this.redirectToLogin();
      return;
    }

    // Update UI for logged-in user
    this.updateUserInterface();
    this.setupLogoutHandlers();
  }

  // Get current user from storage
  getCurrentUser() {
    // Check localStorage first (remember me)
    let user = localStorage.getItem(STORAGE_KEYS.currentUser);
    if (user) {
      return JSON.parse(user);
    }

    // Check sessionStorage
    user = sessionStorage.getItem(STORAGE_KEYS.currentUser);
    if (user) {
      return JSON.parse(user);
    }

    return null;
  }

  // Check if user is logged in
  isLoggedIn() {
    return this.currentUser !== null;
  }

  // Redirect to login page
  redirectToLogin() {
    // Store current page to redirect back after login
    sessionStorage.setItem(STORAGE_KEYS.returnUrl, window.location.href);
    window.location.href = "login.html";
  }

  // Update UI elements for logged-in user
  updateUserInterface() {
    if (!this.currentUser) return;

    // Update user name in header or elsewhere
    const userNameElements = document.querySelectorAll(".user-name");
    userNameElements.forEach((element) => {
      element.textContent = `${this.currentUser.firstName} ${this.currentUser.lastName}`;
    });

    // Update greeting elements
    const greetingElements = document.querySelectorAll(".user-greeting");
    greetingElements.forEach((element) => {
      element.textContent = `Welcome back, ${this.currentUser.firstName}!`;
    });

    // Show/hide user-specific elements
    const userOnlyElements = document.querySelectorAll(".user-only");
    userOnlyElements.forEach((element) => {
      element.style.display = "block";
    });

    const guestOnlyElements = document.querySelectorAll(".guest-only");
    guestOnlyElements.forEach((element) => {
      element.style.display = "none";
    });
  }

  // Setup logout handlers
  setupLogoutHandlers() {
    // Handle logout buttons
    const logoutButtons = document.querySelectorAll(
      ".logout-btn, .logout-link"
    );
    logoutButtons.forEach((button) => {
      button.addEventListener("click", (e) => {
        e.preventDefault();
        this.logout();
      });
    });

    // Handle logout keyboard shortcut (Ctrl+L)
    document.addEventListener("keydown", (e) => {
      if (e.ctrlKey && e.key === "l") {
        e.preventDefault();
        this.logout();
      }
    });
  }

  // Logout user
  logout() {
    // Clear user data
    localStorage.removeItem(STORAGE_KEYS.currentUser);
    sessionStorage.removeItem(STORAGE_KEYS.currentUser);
    sessionStorage.removeItem(STORAGE_KEYS.returnUrl);

    // Show logout message
    this.showLogoutMessage();

    // Redirect to login page
    setTimeout(() => {
      window.location.href = "login.html";
    }, 1000);
  }

  // Show logout message
  showLogoutMessage() {
    const message = document.createElement("div");
    message.className = "toast";
    message.setAttribute("role", "status");
    message.textContent = "You have been logged out.";

    document.body.appendChild(message);

    // Remove message after 3 seconds
    setTimeout(() => {
      message.remove();
    }, 3000);
  }

  // Get user preferences
  getUserPreferences() {
    return this.currentUser ? this.currentUser.preferences : null;
  }

  // Update user preferences
  updateUserPreferences(newPreferences) {
    if (!this.currentUser) return;

    this.currentUser.preferences = {
      ...this.currentUser.preferences,
      ...newPreferences,
    };

    // Update in storage
    const storageKey = localStorage.getItem(STORAGE_KEYS.currentUser)
      ? STORAGE_KEYS.currentUser
      : null;
    if (storageKey) {
      localStorage.setItem(storageKey, JSON.stringify(this.currentUser));
    } else {
      sessionStorage.setItem(
        STORAGE_KEYS.currentUser,
        JSON.stringify(this.currentUser)
      );
    }

    // Update in users database
    this.updateUserInDatabase();
  }

  // Update user in localStorage database
  updateUserInDatabase() {
    const users = JSON.parse(localStorage.getItem(STORAGE_KEYS.users) || "[]");
    const userIndex = users.findIndex((u) => u.id === this.currentUser.id);

    if (userIndex !== -1) {
      users[userIndex] = this.currentUser;
      localStorage.setItem(STORAGE_KEYS.users, JSON.stringify(users));
    }
  }
}

// Initialize page protection
const pageProtection = new PageProtection();

// Export for use in other scripts
window.pageProtection = pageProtection;
