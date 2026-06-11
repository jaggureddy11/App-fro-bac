// goTABb UI Simulator Logic

// Global Application State
const state = {
    currentScreen: 'splash',
    dualMode: 'flat', // 'pg' or 'flat'
    selectedCity: 'Bengaluru',
    selectedArea: 'Indiranagar',
    searchQuery: '',
    savedStays: [],
    locationTab: 'search',
    pinnedCoords: { x: 180, y: 220 },
    
    // Filters State
    filters: {
        sharing: 'single',
        furnishing: 'semi-furnished',
        bachelorFriendly: true,
        budgetMax: 25000,
        layout: [] // '1RK', '1BHK', '2BHK', '3BHK'
    },

    // Bounty Wizard Data
    bountyWizard: {
        step: 1,
        location: 'Bengaluru, Indiranagar, 12th Main Rd',
        propertyLink: 'https://www.magicbricks.com/propertyDetails/Sunrise-Apartment-1BHK-Flat-For-Rent-in-Indiranagar-Bangalore-pd-987654',
        stayType: 'flat', // 'pg' or 'flat'
        preferences: {
            roomType: 'Private Room',
            genderPref: 'no-pref',
            foodPref: 'veg',
            budget: '15,000 - 20,000'
        },
        timeline: {
            moveInDate: '2026-07-01',
            stayDuration: '6'
        },
        fee: 399
    },

    // Live tracking simulation coordinates
    tracking: {
        progress: 0,
        intervalId: null,
        dudeX: 120,
        dudeY: 280
    },

    // Mock Chat history
    chats: [
        { sender: 'dude', text: 'Hey there! I am Rahul. I am headed to Sunrise Apartment now to verify it for you.', time: '12:00 PM' }
    ]
};

// Properties Database (High fidelity list)
const properties = {
    flat: [
        {
            id: 'sunrise',
            title: 'Sunrise Apartment',
            area: 'Indiranagar, Bengaluru',
            price: '₹18,500/mo',
            rating: '4.8',
            bhk: '1 BHK',
            furnishing: 'Semi-Furnished',
            img: 'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=400&q=80',
            verified: true,
            features: ['Power Backup', '24/7 Water', 'Gated Security']
        },
        {
            id: 'green-valley',
            title: 'Green Valley Residency',
            area: 'HSR Layout, Bengaluru',
            price: '₹22,000/mo',
            rating: '4.7',
            bhk: '2 BHK',
            furnishing: 'Fully-Furnished',
            img: 'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=400&q=80',
            verified: true,
            features: ['Gym Access', 'Parking space', 'Balcony view']
        },
        {
            id: 'metro-heights',
            title: 'Metro Heights',
            area: 'Indiranagar, Bengaluru',
            price: '₹28,500/mo',
            rating: '4.5',
            bhk: '3 BHK',
            furnishing: 'Semi-Furnished',
            img: 'https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?auto=format&fit=crop&w=400&q=80',
            verified: false,
            features: ['Lift Access', 'Close to Metro', 'Security Guard']
        }
    ],
    pg: [
        {
            id: 'starlight-coliving',
            title: 'Starlight Coliving PG',
            area: 'Koramangala, Bengaluru',
            price: '₹12,000/mo',
            rating: '4.9',
            bhk: 'Single Sharing',
            furnishing: 'Fully-Furnished',
            img: 'https://images.unsplash.com/photo-1554995207-c18c203602cb?auto=format&fit=crop&w=400&q=80',
            verified: true,
            features: ['High-speed Wi-Fi', 'Daily Meals', 'Housekeeping']
        },
        {
            id: 'skyline-stay',
            title: 'Skyline Luxury Stay PG',
            area: 'Indiranagar, Bengaluru',
            price: '₹14,500/mo',
            rating: '4.6',
            bhk: 'Double Sharing',
            furnishing: 'Fully-Furnished',
            img: 'https://images.unsplash.com/photo-1598928506311-c55ded91a20c?auto=format&fit=crop&w=400&q=80',
            verified: true,
            features: ['AC Rooms', 'Lounge Access', 'Weekly Events']
        }
    ]
};

// Screen definitions matching stitch screens
const SCREENS = {
    splash: 'Splash Screen',
    onboarding1: 'Onboarding - Slide 1',
    onboarding2: 'Onboarding - Slide 2',
    onboarding3: 'Onboarding - Slide 3',
    otpInput: 'OTP Input',
    otpVerify: 'OTP Verification',
    otpSuccess: 'OTP Success',
    profileSetup: 'Profile Setup',
    home: 'Home Dashboard',
    filters: 'Filter Bottom Sheet',
    searchResults: 'Search Results',
    propertyDetail: 'Property Detail',
    bountyStep1: 'Post Bounty - Step 1: Location',
    bountyStep2: 'Post Bounty - Step 2: Preferences',
    bountyStep3: 'Post Bounty - Step 3: Timeline',
    bountyStep4: 'Post Bounty - Step 4: Fee',
    bountyStep5: 'Post Bounty - Step 5: Review',
    bountySuccess: 'Post Bounty - Success Screen',
    bountyWaiting: 'Bounty Detail - Waiting',
    bountyTracking: 'Bounty Detail - Live Tracking',
    dudeReport: 'Full Dude Report',
    bountyApproval: 'Bounty Approval Screen',
    dispute: 'Dispute Screen',
    chat: 'Chat with Rahul S.',
    messagesList: 'Messages List',
    profileEdit: 'Edit Profile',
    notifications: 'Notifications Screen',
    savedStays: 'Saved Stays',
    notifPrefs: 'Notification Preferences',
    locationSelector: 'Select Location & Map Pin'
};

// Initialize Application
document.addEventListener('DOMContentLoaded', () => {
    // Check if already logged in
    const existingUser = GoTABb.Auth.getUser();
    if (existingUser) {
        // Reconnect WebSocket with saved token
        SocketService.connect(GoTABb.Auth.getToken());
        console.log('Restored session for:', existingUser.phone);
        
        // Update avatar initials
        const avatarEl = document.querySelector('[onclick="goToScreen(\'profileEdit\')"]');
        if (avatarEl && existingUser.name) {
            const initials = existingUser.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
            avatarEl.innerText = initials || 'US';
        }
    }

    initRouter();
    initControllerPanel();
    initSimulatedEvents();
    renderAreasList();
    renderProperties();

    // OTP auto-focus and input navigation helper
    const otpInputsContainer = document.getElementById('otp-inputs-container');
    if (otpInputsContainer) {
        const inputs = otpInputsContainer.querySelectorAll('input');
        inputs.forEach((input, index) => {
            input.addEventListener('input', (e) => {
                const value = e.target.value;
                if (value.length === 1 && index < inputs.length - 1) {
                    inputs[index + 1].focus();
                }
            });

            input.addEventListener('keydown', (e) => {
                if (e.key === 'Backspace' && !e.target.value && index > 0) {
                    inputs[index - 1].focus();
                }
            });

            input.addEventListener('paste', (e) => {
                const pasteData = e.clipboardData.getData('text');
                if (pasteData && pasteData.length === 6 && /^\d+$/.test(pasteData)) {
                    inputs.forEach((inp, idx) => {
                        inp.value = pasteData[idx];
                    });
                    inputs[5].focus();
                    e.preventDefault();
                }
            });
        });
    }

    // Budget slider listener in filter sheet
    const budgetSlider = document.getElementById('filter-budget-max');
    const budgetVal = document.getElementById('filter-budget-value');
    if (budgetSlider && budgetVal) {
        budgetSlider.addEventListener('input', (e) => {
            budgetVal.innerText = `Max: ₹${parseInt(e.target.value).toLocaleString('en-IN')}`;
        });
    }

    // Load initial notifications and start interval if logged in
    if (GoTABb.Auth.isLoggedIn()) {
        loadNotifications();
        setInterval(loadNotifications, 30000);
    }

    // Typing listener for chat input
    const chatInput = document.getElementById('chat-input-bar');
    if (chatInput) {
        chatInput.addEventListener('input', () => {
            if (state.activeChatBountyId) {
                SocketService.sendTyping(state.activeChatBountyId);
            }
        });
    }

    // Auto navigate from Splash to Onboarding after 2.5s
    setTimeout(() => {
        if (state.currentScreen === 'splash') {
            if (GoTABb.Auth.isLoggedIn()) {
                goToScreen('home');
            } else {
                goToScreen('onboarding1');
            }
        }
    }, 2500);
});

// Navigation Router
function goToScreen(screenId) {
    state.currentScreen = screenId;
    
    // Hide all screens in mobile mock
    document.querySelectorAll('[data-screen]').forEach(el => {
        el.classList.add('hidden');
    });

    // Show selected screen with a subtle slide transition animation
    const activeScreen = document.querySelector(`[data-screen="${screenId}"]`);
    if (activeScreen) {
        activeScreen.classList.remove('hidden');
        activeScreen.classList.add('slide-in');
        setTimeout(() => activeScreen.classList.remove('slide-in'), 450);
        
        // Trigger specific screen activation lifecycle hooks
        onScreenVisible(screenId);
    }

    // Update Controller Active state highlight
    document.querySelectorAll('.control-btn').forEach(btn => {
        if (btn.getAttribute('data-target') === screenId) {
            btn.classList.add('bg-primary-container', 'text-white', 'font-semibold');
            btn.classList.remove('text-gray-400');
        } else {
            btn.classList.remove('bg-primary-container', 'text-white', 'font-semibold');
            btn.classList.add('text-gray-400');
        }
    });

    // Update Simulator description sidebar content
    updateDescriptionPanel(screenId);
}

// Hook called when a screen becomes visible
function onScreenVisible(screenId) {
    // Stop tracking animation if moving away from tracking screen
    if (screenId !== 'bountyTracking') {
        stopTrackingSimulation();
    } else {
        startTrackingSimulation();
    }

    if (screenId !== 'chat' && state.chatUnsubscribe) {
        state.chatUnsubscribe();
        state.chatUnsubscribe = null;
    }

    if (screenId === 'home') {
        getCurrentLocationAndLoadProperties();
        loadNotifications();
    } else if (screenId === 'profileEdit') {
        loadProfile();
    } else if (screenId === 'notifications') {
        loadNotifications(true); // mark as read when entering notifications screen
    } else if (screenId === 'messagesList') {
        loadActiveConversations();
    } else if (screenId === 'bountyWaiting') {
        loadBountyWaiting();
    }

    if (screenId === 'locationSelector') {
        renderAreasList();
        if (state.locationTab === 'map') {
            setTimeout(initLocationMapCanvas, 50);
        }
    }

    // Scroll mobile frame container to top
    const screenEl = document.querySelector(`[data-screen="${screenId}"]`);
    if (screenEl) screenEl.scrollTop = 0;
}

// Side Panel Descriptions
function updateDescriptionPanel(screenId) {
    const descTitle = document.getElementById('desc-title');
    const descContent = document.getElementById('desc-content');
    const flowTip = document.getElementById('flow-tip');

    descTitle.innerHTML = SCREENS[screenId] || 'Screen Details';
    
    let desc = '';
    let tip = '';

    switch(screenId) {
        case 'splash':
            desc = 'The opening splash screen displays the premium <strong>goTABb</strong> branding with a subtle gradient animation and floating ambient logo. Playfair Display headings convey reliability.';
            tip = 'Wait 2.5 seconds or click the <em>Skip/Next</em> controls in the left panel to move directly into onboarding.';
            break;
        case 'onboarding1':
            desc = '<strong>Slide 1: Moving to a new city?</strong> Focuses on the user frustration of travel times, multiple visits, and relocation stress, introducing the goTABb solution.';
            tip = 'Swipe or click <strong>Next</strong> to transition to Slide 2.';
            break;
        case 'onboarding2':
            desc = '<strong>Slide 2: Hand-selected stays, verified.</strong> Showcases goTABb’s premium database of PGs, Hostels, and Independent Flats with filters.';
            tip = 'Click <strong>Next</strong> to transition to Slide 3.';
            break;
        case 'onboarding3':
            desc = '<strong>Slide 3: Meet your personal Dude.</strong> Explains the core value proposition: local Dudes conducting inspections, generating check-lists, and streaming live feeds.';
            tip = 'Click <strong>Get Started</strong> to jump into the Login/OTP Flow.';
            break;
        case 'otpInput':
            desc = 'Secure phone number entry screen. Styled with large inputs, premium spacing, and secondary amber highlights.';
            tip = 'Type a simulated number and press <strong>Send OTP</strong>.';
            break;
        case 'otpVerify':
            desc = 'OTP confirmation interface containing an dynamic numerical code entry and a simulated countdown timer.';
            tip = 'Click the code digits to mock code entry or click <strong>Verify Code</strong>.';
            break;
        case 'otpSuccess':
            desc = 'A high-fidelity success confirmation state showing that the number has been successfully verified. Features a smooth green checklist circle.';
            tip = 'Automatically transitions to Profile setup or click <strong>Continue</strong>.';
            break;
        case 'profileSetup':
            desc = 'Simple quick onboarding profile builder asking for name, email, and preferences (students vs professional) to customize discovery matching.';
            tip = 'Click <strong>Save & Explore</strong> to enter the main app dashboard.';
            break;
        case 'home':
            desc = 'The core discovery page. Features a dual PG/Flat toggle, localized search filters bottom-sheet triggers, and a high-fidelity property grid.';
            tip = 'Toggle the <strong>PG / Flat tab</strong>. Click the <strong>Filter icon</strong> on the search bar or click on **Sunrise Apartment** to inspect details.';
            break;
        case 'filters':
            desc = 'Slide-up modal bottom-sheet interface allowing users to adjust budget, furnishing levels, sharing modes, and layout constraints (1BHK/2BHK/3BHK).';
            tip = 'Click <strong>Apply Filters</strong> to update the listing grid.';
            break;
        case 'propertyDetail':
            desc = 'Detailed view of **Sunrise Apartment** or **Green Valley**. Displays architectural photos, features tags, pricing, and the core call-to-action: **"Hire a Dude to visit this place"**.';
            tip = 'Click the large amber button <strong>Post a verification Bounty</strong> to request an inspection.';
            break;
        case 'bountyStep1':
            desc = '<strong>Bounty Wizard: Step 1</strong>. The seeker confirms the address and pastes the external property portal link (e.g. from MagicBricks or NoBroker).';
            tip = 'Confirm the fields and press <strong>Next Step</strong>.';
            break;
        case 'bountyStep2':
            desc = '<strong>Bounty Wizard: Step 2</strong>. Seeker specifies custom room preferences, gender parameters, and vegetarian/non-vegetarian kitchen specifications.';
            tip = 'Press <strong>Continue</strong>.';
            break;
        case 'bountyStep3':
            desc = '<strong>Bounty Wizard: Step 3</strong>. Seeker sets a date for the visit and defines duration limits.';
            tip = 'Confirm timeline and press <strong>Timeline Details OK</strong>.';
            break;
        case 'bountyStep4':
            desc = '<strong>Bounty Wizard: Step 4</strong>. Fee transparency breakout. Displays a breakdown showing a low base price plus mileage, building trust.';
            tip = 'Press <strong>Confirm & Pay Fee</strong>.';
            break;
        case 'bountyStep5':
            desc = '<strong>Bounty Wizard: Step 5</strong>. A summary review of the location, preference criteria, timelines, and payment options.';
            tip = 'Press <strong>Pay & Post Bounty</strong> to complete.';
            break;
        case 'bountySuccess':
            desc = 'Success page verifying the bounty request has been received. Playfully announces that "Your Dude is matching now!"';
            tip = 'Click <strong>Track Status</strong> to transition to active monitoring.';
            break;
        case 'bountyWaiting':
            desc = 'Passive state of the posted bounty. Displays details while the system assigns a local Dude representative.';
            tip = 'Click the simulated action button in the right panel: <strong>"Simulate Dude Assignment"</strong> to assign Rahul S.';
            break;
        case 'bountyTracking':
            desc = '<strong>Live Uber-style map tracking.</strong> seeker observes the designated Dude approaching the building location on a simulated coordinates map in real-time.';
            tip = 'Click <strong>"Start Moving"</strong> in the right-side events panel to watch the Dude indicator travel along roads.';
            break;
        case 'dudeReport':
            desc = '<strong>Verified Dude Inspection Report</strong>. An extremely comprehensive list showing high-res verified images, plumbing checks, light fixture toggles, lock security levels, and audio reviews.';
            tip = 'Read through the checklist and click <strong>Proceed to Approval</strong> at the bottom.';
            break;
        case 'bountyApproval':
            desc = 'A final review screen where the seeker can Approve the report (confirming the stay is real) or raise a Dispute.';
            tip = 'Click <strong>Approve & Finalize</strong> or click <strong>Dispute Verification</strong>.';
            break;
        case 'chat':
            desc = 'Real-time chat interface with your assigned Dude (Rahul S.). Allows exchanging images, asking questions about specific items, and sharing location details.';
            tip = 'Type a question in the chat bar (e.g. <em>"Are there windows?"</em>) and Rahul will respond instantly!';
            break;
        default:
            desc = 'An elegant premium screen designed for the goTABb mobile application journey.';
            tip = 'Use the left and center panels to navigate.';
    }

    descContent.innerHTML = desc;
    flowTip.innerHTML = tip;
}

// Left Controller Panel Navigation Hookup
function initRouter() {
    document.querySelectorAll('.control-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const screen = btn.getAttribute('data-target');
            goToScreen(screen);
        });
    });
}

// Right panel event simulation triggers
function initSimulatedEvents() {
    const assignBtn = document.getElementById('event-assign-dude');
    const moveBtn = document.getElementById('event-move-dude');
    const messageBtn = document.getElementById('event-simulate-msg');

    if (assignBtn) {
        assignBtn.addEventListener('click', () => {
            if (state.currentScreen === 'bountyWaiting') {
                goToScreen('bountyTracking');
            } else {
                alert('This button is only active during the "Bounty Detail - Waiting" state.');
            }
        });
    }

    if (moveBtn) {
        moveBtn.addEventListener('click', () => {
            if (state.currentScreen === 'bountyTracking') {
                startTrackingSimulation(true);
            } else {
                alert('This button is only active during the "Bounty Detail - Live Tracking" screen.');
            }
        });
    }

    if (messageBtn) {
        messageBtn.addEventListener('click', () => {
            goToScreen('chat');
            setTimeout(() => {
                receiveSimulatedMessage("Hey! I am at the apartment now. Plumbing looks good but there is a slight leak in the kitchen tap. I have marked it in the report.");
            }, 500);
        });
    }
}

// Property Grid Renderer
// Property Grid Renderer
function renderProperties() {
    const list = properties[state.dualMode];
    const container = document.getElementById('property-grid');
    if (!container) return;

    // Filter properties matching selected area (case-insensitive)
    const filtered = list.filter(prop => prop.area.toLowerCase().includes(state.selectedArea.toLowerCase()));

    container.innerHTML = '';
    if (filtered.length === 0) {
        container.innerHTML = `
            <div class="flex flex-col items-center justify-center py-12 text-center px-6 bg-white rounded-xl border border-gray-100 shadow-sm">
                <span class="material-symbols-outlined text-[48px] text-gray-300 mb-3">location_off</span>
                <h4 class="font-bold text-gray-900 mb-1">No stays in ${state.selectedArea}</h4>
                <p class="text-xs text-gray-500 max-w-[200px]">We don't have verified PGs/Flats in this area yet. Try Indiranagar or HSR Layout!</p>
            </div>
        `;
        return;
    }

    filtered.forEach(prop => {
        const card = document.createElement('div');
        card.className = 'bg-white rounded-xl overflow-hidden shadow-sm border border-gray-100 hover:shadow-md transition-shadow cursor-pointer mb-4';
        card.innerHTML = `
            <div class="relative h-44 bg-gray-100">
                <img src="${prop.img}" class="w-full h-full object-cover" alt="${prop.title}">
                ${prop.verified ? '<span class="absolute top-2 left-2 bg-[#18181b] text-white text-[10px] font-semibold px-2 py-0.5 rounded-full flex items-center"><span class="material-symbols-outlined text-[12px] mr-0.5">verified</span>Verified</span>' : ''}
                <button onclick="toggleSaveStay('${prop.id}', event)" class="absolute top-2 right-2 w-8 h-8 rounded-full bg-white/80 backdrop-blur-sm flex items-center justify-center text-gray-500 hover:text-red-500 transition-colors">
                    <span class="material-symbols-outlined text-[18px]" id="heart-${prop.id}">${state.savedStays.includes(prop.id) ? 'favorite' : 'favorite_border'}</span>
                </button>
            </div>
            <div class="p-4">
                <div class="flex items-center justify-between mb-1">
                    <span class="text-[11px] font-semibold uppercase tracking-wider text-[#BA7517]">${prop.bhk} • ${prop.furnishing}</span>
                    <span class="text-[12px] font-medium text-gray-700 flex items-center"><span class="material-symbols-outlined text-[14px] text-amber-500 mr-0.5">star</span>${prop.rating}</span>
                </div>
                <h3 class="font-semibold text-gray-900 text-body-md truncate">${prop.title}</h3>
                <p class="text-[12px] text-gray-500 mb-2 flex items-center"><span class="material-symbols-outlined text-[14px] mr-0.5">location_on</span>${prop.area}</p>
                <div class="flex items-center justify-between border-t border-gray-50 pt-3 mt-1">
                    <span class="font-price-sm text-price-sm text-gray-900 font-bold">${prop.price}</span>
                    <span class="text-[11px] text-[#18181b] font-semibold flex items-center">View Details <span class="material-symbols-outlined text-[12px] ml-0.5">chevron_right</span></span>
                </div>
            </div>
        `;
        card.addEventListener('click', (e) => {
            // Check if clicked button
            if (e.target.closest('button')) return;
            goToPropertyDetail(prop.id);
        });
        container.appendChild(card);
    });
}

// Toggle Save Stay
window.toggleSaveStay = function(propId, event) {
    if (event) event.stopPropagation();
    const idx = state.savedStays.indexOf(propId);
    if (idx > -1) {
        state.savedStays.splice(idx, 1);
    } else {
        state.savedStays.push(propId);
    }
    
    // Update active heart icon
    const heart = document.getElementById(`heart-${propId}`);
    if (heart) {
        heart.innerHTML = state.savedStays.includes(propId) ? 'favorite' : 'favorite_border';
        heart.style.color = state.savedStays.includes(propId) ? '#ba1a1a' : '';
    }
    
    renderProperties();
    renderSavedStaysScreen();
};

// Toggle Home Tabs
window.setDualMode = function(mode) {
    state.dualMode = mode;
    const flatTab = document.getElementById('tab-flat');
    const pgTab = document.getElementById('tab-pg');
    
    if (mode === 'flat') {
        flatTab.className = 'flex-1 py-2 text-center text-[13px] font-bold text-white rounded-lg bg-[#18181b] shadow-sm transition-all';
        pgTab.className = 'flex-1 py-2 text-center text-[13px] font-medium text-gray-500 rounded-lg transition-all';
    } else {
        pgTab.className = 'flex-1 py-2 text-center text-[13px] font-bold text-white rounded-lg bg-[#18181b] shadow-sm transition-all';
        flatTab.className = 'flex-1 py-2 text-center text-[13px] font-medium text-gray-500 rounded-lg transition-all';
    }
    if (GoTABb.Auth.isLoggedIn()) {
        if (state.userCoords) {
            loadNearbyProperties(state.userCoords.lat, state.userCoords.lng);
        } else {
            getCurrentLocationAndLoadProperties();
        }
    } else {
        renderProperties();
    }
};

// Filter Functions
window.toggleFilterLayout = function(layout) {
    const idx = state.filters.layout.indexOf(layout);
    if (idx > -1) {
        state.filters.layout.splice(idx, 1);
    } else {
        state.filters.layout.push(layout);
    }
    
    // Update button states in HTML
    const btn = document.getElementById(`filter-${layout}`);
    if (btn) {
        if (state.filters.layout.includes(layout)) {
            btn.classList.add('bg-[#18181b]', 'text-white', 'border-transparent');
            btn.classList.remove('bg-gray-100', 'text-gray-700', 'border-gray-200');
        } else {
            btn.classList.remove('bg-[#18181b]', 'text-white', 'border-transparent');
            btn.classList.add('bg-gray-100', 'text-gray-700', 'border-gray-200');
        }
    }
};

window.applyFilters = function() {
    goToScreen('home');
};

// Search Results trigger
window.triggerSearch = function() {
    const input = document.getElementById('home-search-input');
    if (input) {
        state.searchQuery = input.value;
    }
    goToScreen('searchResults');
};

// Property Details Route Setup
function goToPropertyDetail(propId) {
    // Dynamically update Property Details UI
    const allProps = [...properties.flat, ...properties.pg];
    const prop = allProps.find(p => p.id === propId);
    
    if (prop) {
        const detailImg = document.getElementById('detail-img');
        const detailTitle = document.getElementById('detail-title');
        const detailPrice = document.getElementById('detail-price');
        const detailArea = document.getElementById('detail-area');
        const detailBhk = document.getElementById('detail-bhk');
        
        if (detailImg) detailImg.style.backgroundImage = `url('${prop.img}')`;
        if (detailTitle) detailTitle.innerText = prop.title;
        if (detailPrice) detailPrice.innerText = prop.price;
        if (detailArea) detailArea.innerText = prop.area;
        if (detailBhk) detailBhk.innerText = prop.bhk;
        
        // Link target in wizard step 1
        state.bountyWizard.propertyLink = `https://www.gotabb.com/stays/${prop.id}`;
        const wizardLinkInput = document.getElementById('bounty-link-input');
        if (wizardLinkInput) wizardLinkInput.value = state.bountyWizard.propertyLink;
    }
    goToScreen('propertyDetail');
}

// Bounty Wizard Logic
window.setBountyStayType = function(type) {
    state.bountyWizard.stayType = type;
    const flatBtn = document.getElementById('wizard-stay-flat');
    const pgBtn = document.getElementById('wizard-stay-pg');
    
    if (type === 'flat') {
        flatBtn.className = 'flex-1 py-3 text-center border-2 border-[#18181b] rounded-xl text-[#18181b] font-bold bg-[#18181b]/5';
        pgBtn.className = 'flex-1 py-3 text-center border-2 border-gray-200 rounded-xl text-gray-500 font-semibold';
    } else {
        pgBtn.className = 'flex-1 py-3 text-center border-2 border-[#18181b] rounded-xl text-[#18181b] font-bold bg-[#18181b]/5';
        flatBtn.className = 'flex-1 py-3 text-center border-2 border-gray-200 rounded-xl text-gray-500 font-semibold';
    }
};

window.saveWizardStep1 = function() {
    const locInput = document.getElementById('bounty-loc-input');
    const linkInput = document.getElementById('bounty-link-input');
    if (locInput) state.bountyWizard.location = locInput.value;
    if (linkInput) state.bountyWizard.propertyLink = linkInput.value;
    goToScreen('bountyStep2');
};

window.saveWizardStep2 = function() {
    // Grab selected sharing radio or custom
    const gender = document.querySelector('input[name="wizard-gender"]:checked');
    if (gender) state.bountyWizard.preferences.genderPref = gender.value;
    
    goToScreen('bountyStep3');
};

window.saveWizardStep3 = function() {
    const date = document.getElementById('wizard-date-input');
    const dur = document.getElementById('wizard-duration-input');
    if (date) state.bountyWizard.timeline.moveInDate = date.value;
    if (dur) state.bountyWizard.timeline.stayDuration = dur.value;
    
    goToScreen('bountyStep4');
};

window.saveWizardStep4 = function() {
    // Populate review summary values
    document.getElementById('rev-loc').innerText = state.bountyWizard.location;
    document.getElementById('rev-pref').innerText = `${state.bountyWizard.preferences.roomType} (${state.bountyWizard.preferences.genderPref})`;
    document.getElementById('rev-time').innerText = `Move in: ${state.bountyWizard.timeline.moveInDate} for ${state.bountyWizard.timeline.stayDuration} months`;
    document.getElementById('rev-fee').innerText = `₹${state.bountyWizard.fee}`;
    
    goToScreen('bountyStep5');
};

// Tracking coordinates simulation animation
function startTrackingSimulation(autoMove = false) {
    stopTrackingSimulation();
    
    const canvas = document.getElementById('tracking-map-canvas');
    if (!canvas) return;
    
    const ctx = canvas.getContext('2d');
    state.tracking.progress = 0;
    
    // Define simple road paths
    const drawMap = (prog) => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        
        // Background Grid
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1;
        for (let i = 0; i < canvas.width; i += 20) {
            ctx.beginPath();
            ctx.moveTo(i, 0);
            ctx.lineTo(i, canvas.height);
            ctx.stroke();
            
            ctx.beginPath();
            ctx.moveTo(0, i);
            ctx.lineTo(canvas.width, i);
            ctx.stroke();
        }

        // Draw Roads
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 16;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        
        ctx.beginPath();
        ctx.moveTo(30, 280);
        ctx.lineTo(250, 280);
        ctx.lineTo(250, 100);
        ctx.stroke();
        
        // Draw Route Line (in active state)
        ctx.strokeStyle = '#BA7517';
        ctx.lineWidth = 4;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(30, 280);
        ctx.lineTo(250, 280);
        ctx.lineTo(250, 100);
        ctx.stroke();
        ctx.setLineDash([]);
        
        // Draw Destination Marker
        ctx.fillStyle = '#18181b';
        ctx.beginPath();
        ctx.arc(250, 100, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
        
        // Draw text label for destination
        ctx.font = '10px sans-serif';
        ctx.fillStyle = '#18181b';
        ctx.fillText('Sunrise Apt', 210, 85);
        
        // Calculate Dude Position
        let x = state.tracking.dudeX || 30;
        let y = state.tracking.dudeY || 280;
        
        if (!state.tracking.useLiveCoords) {
            if (prog < 0.6) {
                // Horizontal path: 30 -> 250 (progress scaled)
                const horizontalRatio = prog / 0.6;
                x = 30 + (250 - 30) * horizontalRatio;
                y = 280;
            } else {
                // Vertical path: 280 -> 100
                const verticalRatio = (prog - 0.6) / 0.4;
                x = 250;
                y = 280 + (100 - 280) * verticalRatio;
            }
            state.tracking.dudeX = x;
            state.tracking.dudeY = y;
        }
        
        // Draw Dude Pulse circle
        ctx.fillStyle = 'rgba(186, 117, 23, 0.2)';
        ctx.beginPath();
        ctx.arc(x, y, 12 + Math.sin(Date.now() / 150) * 3, 0, Math.PI * 2);
        ctx.fill();
        
        // Draw Dude Marker (Bike indicator)
        ctx.fillStyle = '#BA7517';
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
    };

    // Animation loop
    const animate = () => {
        if (state.currentScreen !== 'bountyTracking') return;
        
        if (autoMove) {
            state.tracking.progress = Math.min(1.0, state.tracking.progress + 0.003);
            if (state.tracking.progress >= 1.0) {
                // Done moving, trigger auto transition to Dude Report
                autoMove = false;
                setTimeout(() => {
                    alert('Rahul S. has arrived and uploaded the property checklist!');
                    goToScreen('dudeReport');
                }, 1000);
            }
        }
        
        drawMap(state.tracking.progress);
        state.tracking.intervalId = requestAnimationFrame(animate);
    };

    state.tracking.intervalId = requestAnimationFrame(animate);
}

function stopTrackingSimulation() {
    if (state.tracking.intervalId) {
        cancelAnimationFrame(state.tracking.intervalId);
        state.tracking.intervalId = null;
    }
    state.tracking.useLiveCoords = false;
}

// Saved Stays Screen Renderer
function renderSavedStaysScreen() {
    const listContainer = document.getElementById('saved-list-container');
    if (!listContainer) return;
    
    if (state.savedStays.length === 0) {
        listContainer.innerHTML = `
            <div class="flex flex-col items-center justify-center py-16 text-center px-6">
                <span class="material-symbols-outlined text-[64px] text-gray-300 mb-4">favorite_border</span>
                <h4 class="font-bold text-gray-900 mb-1">No saved stays</h4>
                <p class="text-xs text-gray-500">Tap the heart icon on any PG or Flat card to save them here for quick access.</p>
            </div>
        `;
        return;
    }
    
    listContainer.innerHTML = '';
    const allProps = [...properties.flat, ...properties.pg];
    
    state.savedStays.forEach(id => {
        const prop = allProps.find(p => p.id === id);
        if (!prop) return;
        
        const card = document.createElement('div');
        card.className = 'flex bg-white rounded-xl overflow-hidden shadow-sm border border-gray-100 p-3 mb-3 cursor-pointer';
        card.innerHTML = `
            <img src="${prop.img}" class="w-20 h-20 object-cover rounded-lg mr-3" alt="${prop.title}">
            <div class="flex-1 min-w-0">
                <h4 class="font-bold text-gray-900 text-[14px] truncate">${prop.title}</h4>
                <p class="text-[11px] text-gray-500 truncate mb-1">${prop.area}</p>
                <div class="flex items-center justify-between mt-2">
                    <span class="font-price-sm text-[13px] font-bold text-gray-900">${prop.price}</span>
                    <button onclick="toggleSaveStay('${prop.id}', event)" class="text-red-500 hover:text-red-700">
                        <span class="material-symbols-outlined text-[18px]">favorite</span>
                    </button>
                </div>
            </div>
        `;
        card.addEventListener('click', (e) => {
            if (e.target.closest('button')) return;
            goToPropertyDetail(prop.id);
        });
        listContainer.appendChild(card);
    });
}

// Controller panel helper
function initControllerPanel() {
    // Screen quick jumps are handled by data-target click listeners inside initRouter
}

// Chat functions
window.sendChatMessage = function() {
    const input = document.getElementById('chat-input-bar');
    if (!input || !input.value.trim()) return;

    const userText = input.value.trim();
    input.value = '';

    if (state.activeChatBountyId) {
        SocketService.sendMessage(state.activeChatBountyId, userText);
    } else {
        // Append user message
        appendMessage('user', userText);

        // Simulate Dude Typing & Response
        simulateDudeTypingResponse(userText);
    }
};

function appendMessage(sender, text) {
    const chatBody = document.getElementById('chat-body-container');
    if (!chatBody) return;

    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const msgDiv = document.createElement('div');
    
    if (sender === 'user') {
        msgDiv.className = 'flex justify-end mb-3';
        msgDiv.innerHTML = `
            <div class="max-w-[75%] bg-[#18181b] text-white px-4 py-2 rounded-2xl rounded-tr-none text-[13px] shadow-sm">
                <p>${text}</p>
                <span class="text-[9px] text-white/70 block text-right mt-1">${time}</span>
            </div>
        `;
    } else {
        msgDiv.className = 'flex justify-start mb-3';
        msgDiv.innerHTML = `
            <div class="max-w-[75%] bg-white text-gray-800 px-4 py-2 rounded-2xl rounded-tl-none text-[13px] shadow-sm border border-gray-100">
                <p>${text}</p>
                <span class="text-[9px] text-gray-400 block mt-1">${time}</span>
            </div>
        `;
    }

    chatBody.appendChild(msgDiv);
    chatBody.scrollTop = chatBody.scrollHeight;
}

function simulateDudeTypingResponse(userText) {
    const chatBody = document.getElementById('chat-body-container');
    if (!chatBody) return;

    // Append typing indicator
    const typingDiv = document.createElement('div');
    typingDiv.id = 'dude-typing-indicator';
    typingDiv.className = 'flex justify-start mb-3';
    typingDiv.innerHTML = `
        <div class="bg-white px-4 py-3 rounded-2xl rounded-tl-none border border-gray-100 flex space-x-1 items-center">
            <div class="w-1.5 h-1.5 rounded-full bg-gray-400 dot-typing"></div>
            <div class="w-1.5 h-1.5 rounded-full bg-gray-400 dot-typing"></div>
            <div class="w-1.5 h-1.5 rounded-full bg-gray-400 dot-typing"></div>
        </div>
    `;
    chatBody.appendChild(typingDiv);
    chatBody.scrollTop = chatBody.scrollHeight;

    // Match smart replies
    let reply = "Got it! I am inspecting that right now. Let me add it to the report checklist.";
    const query = userText.toLowerCase();

    if (query.includes('clean') || query.includes('neat') || query.includes('kitchen')) {
        reply = "The kitchen is pretty decent. Tiles are clean, but the exhaust fan has some grease. I will snap a photo and add it to the checklist.";
    } else if (query.includes('plumb') || query.includes('leak') || query.includes('water') || query.includes('tap')) {
        reply = "Just checked the master bathroom. Taps flow fully. There is a very tiny drop leak under the kitchen sink, but pressure is great.";
    } else if (query.includes('windows') || query.includes('light') || query.includes('dark')) {
        reply = "The room faces East, so it gets plenty of morning sunlight. Windows are large and double-glazed, so metro noise is muted.";
    } else if (query.includes('wifi') || query.includes('internet') || query.includes('speed')) {
        reply = "The current tenant says Airtel Fiber works solid here. Average speeds are around 150 Mbps.";
    }

    setTimeout(() => {
        // Remove typing indicator
        const indicator = document.getElementById('dude-typing-indicator');
        if (indicator) indicator.remove();

        appendMessage('dude', reply);
    }, 1500);
}

function receiveSimulatedMessage(text) {
    appendMessage('dude', text);
}

window.goToLocationMap = function() {
    goToScreen('locationSelector');
    setLocationTab('map');
};

// Select Location & Map Pinning Custom Logic
const areasByCity = {
    Bengaluru: ['Koramangala', 'HSR Layout', 'Indiranagar', 'Whitefield', 'Marathahalli', 'BTM Layout', 'Jayanagar', 'Hebbal'],
    Pune: ['Koregaon Park', 'Kothrud', 'Viman Nagar', 'Baner', 'Hinjewadi'],
    Hyderabad: ['Gachibowli', 'Madhapur', 'Jubilee Hills', 'Banjara Hills', 'Kondapur'],
    Chennai: ['Adyar', 'Velachery', 'Nungambakkam', 'OMR', 'T. Nagar'],
    Mumbai: ['Bandra', 'Andheri West', 'Juhu', 'Powai', 'Colaba'],
    Delhi: ['Connaught Place', 'Hauz Khas', 'Saket', 'Karol Bagh', 'Rajouri Garden']
};

const mockMapPins = [
    { x: 120, y: 150, title: 'Sunrise Apartment', area: 'Indiranagar' },
    { x: 220, y: 180, title: 'Green Valley Residency', area: 'HSR Layout' },
    { x: 80, y: 220, title: 'Metro Heights', area: 'Indiranagar' },
    { x: 160, y: 260, title: 'Starlight Coliving PG', area: 'Koramangala' },
    { x: 270, y: 140, title: 'Skyline Luxury Stay PG', area: 'Indiranagar' }
];

window.setLocationTab = function(tab) {
    state.locationTab = tab;
    const searchBtn = document.getElementById('loc-tab-search');
    const mapBtn = document.getElementById('loc-tab-map');
    const searchContent = document.getElementById('loc-content-search');
    const mapContent = document.getElementById('loc-content-map');
    
    if (tab === 'search') {
        searchBtn.className = 'flex-1 py-2 text-center text-xs font-bold text-[#18181b] border-b-2 border-[#18181b] transition-all';
        mapBtn.className = 'flex-1 py-2 text-center text-xs font-medium text-gray-500 border-b-2 border-transparent hover:text-gray-700 transition-all';
        searchContent.classList.remove('hidden');
        mapContent.classList.add('hidden');
    } else {
        mapBtn.className = 'flex-1 py-2 text-center text-xs font-bold text-[#18181b] border-b-2 border-[#18181b] transition-all';
        searchBtn.className = 'flex-1 py-2 text-center text-xs font-medium text-gray-500 border-b-2 border-transparent hover:text-gray-700 transition-all';
        mapContent.classList.remove('hidden');
        searchContent.classList.add('hidden');
        setTimeout(initLocationMapCanvas, 50);
    }
};

window.selectCity = function(city) {
    state.selectedCity = city;
    
    document.querySelectorAll('#popular-cities-list button').forEach(btn => {
        const id = btn.id.replace('city-', '');
        if (id === city) {
            btn.className = 'px-4 py-2 rounded-full border-2 border-transparent bg-[#18181b] text-white text-xs font-bold flex items-center';
            if (!btn.querySelector('.material-symbols-outlined')) {
                btn.innerHTML = `${city} <span class="material-symbols-outlined text-[12px] ml-1">check</span>`;
            }
        } else {
            btn.className = 'px-4 py-2 rounded-full border-2 border-gray-150 text-gray-500 text-xs font-semibold bg-white hover:border-gray-300';
            btn.innerHTML = id;
        }
    });

    const header = document.getElementById('areas-header');
    if (header) header.innerText = `Popular Areas in ${city}`;
    renderAreasList();
};

window.filterAreas = function() {
    const input = document.getElementById('loc-search-input');
    if (input) {
        renderAreasList(input.value.trim());
    }
};

window.useCurrentLocation = function() {
    alert('GPS location verified! Selected nearest hub: Indiranagar.');
    selectArea('Indiranagar');
};

function selectArea(area) {
    state.selectedArea = area;
    const display = document.getElementById('home-area-display');
    if (display) {
        display.innerHTML = `${area}, ${state.selectedCity.substring(0, 3)} <span class="material-symbols-outlined text-[14px] text-gray-400 ml-0.5">expand_more</span>`;
    }
    renderProperties();
    goToScreen('home');
}

function renderAreasList(filterText = '') {
    const container = document.getElementById('popular-areas-list');
    const countLabel = document.getElementById('areas-count');
    if (!container) return;

    const list = areasByCity[state.selectedCity] || [];
    const filtered = list.filter(area => area.toLowerCase().includes(filterText.toLowerCase()));
    
    if (countLabel) countLabel.innerText = `${filtered.length} Found`;

    container.innerHTML = '';
    filtered.forEach(area => {
        const item = document.createElement('button');
        item.className = 'w-full px-4 py-3 flex items-center text-left hover:bg-gray-50 rounded-xl transition-colors border-b border-gray-50';
        item.innerHTML = `
            <span class="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center text-gray-500 mr-3">
                <span class="material-symbols-outlined text-[16px]">location_on</span>
            </span>
            <span class="text-xs font-bold text-gray-800">${area}</span>
        `;
        item.addEventListener('click', () => {
            selectArea(area);
        });
        container.appendChild(item);
    });
}

function initLocationMapCanvas() {
    const canvas = document.getElementById('loc-map-canvas');
    if (!canvas) return;
    
    const ctx = canvas.getContext('2d');
    const drawMap = () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        
        // Draw grid
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1;
        for (let i = 0; i < canvas.width; i += 20) {
            ctx.beginPath();
            ctx.moveTo(i, 0);
            ctx.lineTo(i, canvas.height);
            ctx.stroke();
            
            ctx.beginPath();
            ctx.moveTo(0, i);
            ctx.lineTo(canvas.width, i);
            ctx.stroke();
        }

        // Draw Roads in Map
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 14;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        
        // Horizontal road
        ctx.beginPath(); ctx.moveTo(0, 180); ctx.lineTo(375, 180); ctx.stroke();
        // Vertical road
        ctx.beginPath(); ctx.moveTo(180, 0); ctx.lineTo(180, 420); ctx.stroke();
        // Diagonal road
        ctx.beginPath(); ctx.moveTo(0, 50); ctx.lineTo(375, 300); ctx.stroke();

        // Draw property markers (mock PGs/flats nearby)
        mockMapPins.forEach(pin => {
            ctx.fillStyle = '#18181b';
            ctx.beginPath();
            ctx.arc(pin.x, pin.y, 7, 0, Math.PI*2);
            ctx.fill();
            
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.5;
            ctx.stroke();

            // Tiny home icon drawing
            ctx.fillStyle = '#ffffff';
            ctx.font = '8px sans-serif';
            ctx.fillText('H', pin.x - 3, pin.y + 3);
        });

        // Pinned location radius check
        const { x, y } = state.pinnedCoords;
        ctx.fillStyle = 'rgba(186, 117, 23, 0.15)';
        ctx.beginPath();
        ctx.arc(x, y, 70, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(186, 117, 23, 0.4)';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Draw Drop Pin (amber primary map marker)
        ctx.fillStyle = '#BA7517';
        ctx.beginPath();
        // Draw a nice teardrop pin
        ctx.moveTo(x, y);
        ctx.bezierCurveTo(x - 8, y - 16, x - 8, y - 24, x, y - 24);
        ctx.bezierCurveTo(x + 8, y - 24, x + 8, y - 16, x, y);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Pin center dot
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(x, y - 16, 3, 0, Math.PI * 2);
        ctx.fill();
    };

    drawMap();
    updateMapPinStats();
}

window.onMapPinClick = function(event) {
    const canvas = document.getElementById('loc-map-canvas');
    if (!canvas) return;
    
    const rect = canvas.getBoundingClientRect();
    
    // Scale the client click coordinates back to the canvas context resolution (375x420)
    // to prevent coordinates drift on scaled viewports / mobile devices.
    const x = (event.clientX - rect.left) * (canvas.width / rect.width);
    const y = (event.clientY - rect.top) * (canvas.height / rect.height);
    
    state.pinnedCoords = { x, y };
    initLocationMapCanvas();
};

function updateMapPinStats() {
    const { x, y } = state.pinnedCoords;
    const statsLabel = document.getElementById('map-pin-stats');
    const addressLabel = document.getElementById('map-pin-address');
    if (!statsLabel || !addressLabel) return;

    // Calculate count of nearby properties
    let count = 0;
    let nearestPin = mockMapPins[0];
    let minDistance = Infinity;

    mockMapPins.forEach(pin => {
        const dist = Math.sqrt(Math.pow(pin.x - x, 2) + Math.pow(pin.y - y, 2));
        if (dist <= 70) {
            count++;
        }
        if (dist < minDistance) {
            minDistance = dist;
            nearestPin = pin;
        }
    });

    const flatCount = Math.ceil(count / 2);
    const pgCount = count - flatCount;

    statsLabel.innerText = `${pgCount} PGs & ${flatCount} Flats found in 1.5 km`;
    
    // Choose address text based on nearest neighborhood pin
    if (nearestPin.area === 'HSR Layout') {
        addressLabel.innerText = 'Sector 4, HSR Layout';
    } else if (nearestPin.area === 'Koramangala') {
        addressLabel.innerText = '80 Feet Road, Koramangala';
    } else {
        addressLabel.innerText = '12th Main Road, Indiranagar';
    }
}

window.confirmMapPin = function() {
    // Choose selectedArea based on pin location
    const { x, y } = state.pinnedCoords;
    let nearestPin = mockMapPins[0];
    let minDistance = Infinity;

    mockMapPins.forEach(pin => {
        const dist = Math.sqrt(Math.pow(pin.x - x, 2) + Math.pow(pin.y - y, 2));
        if (dist < minDistance) {
            minDistance = dist;
            nearestPin = pin;
        }
    });

    selectArea(nearestPin.area);
};

window.openMapPrefDrawer = function() {
    const drawer = document.getElementById('map-pref-drawer');
    const addressLabel = document.getElementById('map-pref-address');
    const mapAddress = document.getElementById('map-pin-address').innerText;
    
    if (addressLabel) addressLabel.innerText = mapAddress;
    if (drawer) {
        drawer.classList.remove('translate-y-full');
        drawer.classList.add('translate-y-0');
    }
};

window.closeMapPrefDrawer = function() {
    const drawer = document.getElementById('map-pref-drawer');
    if (drawer) {
        drawer.classList.add('translate-y-full');
        drawer.classList.remove('translate-y-0');
    }
};

window.setMapPrefMode = function(mode) {
    const flatToggle = document.getElementById('map-toggle-flat');
    const pgToggle = document.getElementById('map-toggle-pg');
    const flatPrefs = document.getElementById('map-prefs-flat');
    const pgPrefs = document.getElementById('map-prefs-pg');
    
    if (mode === 'flat') {
        flatToggle.className = 'flex-1 py-1.5 text-center text-xs font-bold text-white rounded-lg bg-[#18181b] shadow-sm transition-all';
        pgToggle.className = 'flex-1 py-1.5 text-center text-xs font-medium text-gray-500 rounded-lg transition-all';
        flatPrefs.classList.remove('hidden');
        pgPrefs.classList.add('hidden');
    } else {
        pgToggle.className = 'flex-1 py-1.5 text-center text-xs font-bold text-white rounded-lg bg-[#18181b] shadow-sm transition-all';
        flatToggle.className = 'flex-1 py-1.5 text-center text-xs font-medium text-gray-500 rounded-lg transition-all';
        pgPrefs.classList.remove('hidden');
        flatPrefs.classList.add('hidden');
    }
};

window.raiseMapBounty = function() {
    closeMapPrefDrawer();
    
    // Populate tracking address based on pin
    confirmMapPin();
    
    // Go to live tracking screen
    goToScreen('bountyTracking');
    
    // Show instant alert/notification
    alert('Bounty Raised! Dude Rahul S. has accepted your verification request.');
    
    // Auto-run bike tracking movement
    setTimeout(() => {
        startTrackingSimulation(true);
    }, 500);
};

// ── REAL AUTH FLOW HANDLERS ───────────────────────────────────────────────────

window.sendOTP = async function() {
    const phoneInput = document.getElementById('phone-input');
    const phone = phoneInput ? phoneInput.value.replace(/\s+/g, '') : '';
    if (!phone || phone.length < 10) {
        alert('Please enter a valid 10-digit phone number');
        return;
    }
    
    const btn = document.querySelector('[data-screen="otpInput"] button');
    const originalText = btn.innerText;
    btn.innerText = 'Sending...';
    btn.disabled = true;

    try {
        await GoTABb.AuthAPI.sendOTP(phone);
        state.authPhone = phone;
        
        const otpVerifySub = document.querySelector('[data-screen="otpVerify"] p.text-gray-500');
        if (otpVerifySub) {
            otpVerifySub.innerText = `Enter the verification code sent to +91 ${phone.slice(0,5)} ${phone.slice(5)}`;
        }
        
        goToScreen('otpVerify');
        
        // Clear all OTP input values and focus the first one
        const otpInputsContainer = document.getElementById('otp-inputs-container');
        if (otpInputsContainer) {
            const inputs = otpInputsContainer.querySelectorAll('input');
            inputs.forEach(inp => inp.value = '');
            if (inputs[0]) inputs[0].focus();
        }
    } catch (err) {
        alert(err.message || 'Failed to send OTP');
    } finally {
        btn.innerText = originalText;
        btn.disabled = false;
    }
};

window.verifyOTP = async function() {
    const phone = state.authPhone || '9876543210';
    const otpInputsContainer = document.getElementById('otp-inputs-container');
    let otp = '';
    if (otpInputsContainer) {
        const inputs = otpInputsContainer.querySelectorAll('input');
        inputs.forEach(inp => otp += inp.value);
    }

    if (otp.length < 6) {
        alert('Please enter the 6-digit verification code');
        return;
    }

    const btn = document.querySelector('[data-screen="otpVerify"] button');
    const originalText = btn.innerText;
    btn.innerText = 'Verifying...';
    btn.disabled = true;

    try {
        const data = await GoTABb.AuthAPI.verifyOTP(phone, otp);
        SocketService.connect(GoTABb.Auth.getToken());
        
        // Update avatar initials
        const user = data.user;
        const avatarEl = document.querySelector('[onclick="goToScreen(\'profileEdit\')"]');
        if (avatarEl && user.name) {
            const initials = user.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
            avatarEl.innerText = initials || 'US';
        }
        
        state.isNewUser = data.user.isNewUser || !data.user.name;
        goToScreen('otpSuccess');
    } catch (err) {
        alert(err.message || 'Verification failed');
    } finally {
        btn.innerText = originalText;
        btn.disabled = false;
    }
};

window.handleOTPContinue = function() {
    if (state.isNewUser) {
        goToScreen('profileSetup');
    } else {
        goToScreen('home');
    }
};

window.saveProfile = async function() {
    const nameInput = document.getElementById('profile-name');
    const name = nameInput ? nameInput.value.trim() : '';
    if (!name) {
        alert('Please enter your name');
        return;
    }

    const btn = document.querySelector('[data-screen="profileSetup"] button');
    const originalText = btn.innerText;
    btn.innerText = 'Saving...';
    btn.disabled = true;

    try {
        const updatedUser = await GoTABb.UsersAPI.updateProfile({ name });
        // Update stored user
        GoTABb.Auth.setUser(updatedUser);
        
        // Update avatar initials
        const avatarEl = document.querySelector('[onclick="goToScreen(\'profileEdit\')"]');
        if (avatarEl && updatedUser.name) {
            const initials = updatedUser.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
            avatarEl.innerText = initials || 'US';
        }
        
        goToScreen('home');
    } catch (err) {
        alert(err.message || 'Failed to save profile');
    } finally {
        btn.innerText = originalText;
        btn.disabled = false;
    }
};

// ── EXPLORER & PROPERTY SEARCH INTEGRATION ────────────────────────────────────

window.getCurrentLocationAndLoadProperties = function() {
    navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
            state.userCoords = { lat: coords.latitude, lng: coords.longitude };
            loadNearbyProperties(coords.latitude, coords.longitude);
        },
        () => {
            state.userCoords = { lat: 12.9716, lng: 77.5946 };
            loadNearbyProperties(12.9716, 77.5946); // Bangalore fallback
        }
    );
};

window.loadNearbyProperties = async function(lat, lng, filters = {}) {
    const activeFilters = {
        type: state.dualMode.toUpperCase(), // 'FLAT' or 'PG'
        radius: 10,
        ...filters
    };
    
    // Add layout filters if selected
    if (state.filters.layout && state.filters.layout.length > 0) {
        activeFilters.layout = state.filters.layout.join(',');
    }

    // Add budget Max filter if selected
    const budgetSlider = document.getElementById('filter-budget-max');
    if (budgetSlider) {
        activeFilters.budgetMax = budgetSlider.value;
    }
    
    try {
        showLoadingState();
        const propertiesData = await GoTABb.PropertiesAPI.search(lat, lng, activeFilters);
        renderPropertyCards(propertiesData);
    } catch (err) {
        console.warn('Could not load properties:', err.message);
        // Fallback to local rendering if API fails or isn't populated
        renderPropertyCards(properties[state.dualMode]);
    }
};

function showLoadingState() {
    const container = document.getElementById('property-grid');
    if (container) {
        container.innerHTML = `
            <div class="flex flex-col items-center justify-center py-20 text-center">
                <div class="w-10 h-10 border-4 border-gray-200 border-t-[#BA7517] rounded-full animate-spin"></div>
                <p class="text-xs text-gray-500 mt-4">Loading properties nearby...</p>
            </div>
        `;
    }
}

function renderPropertyCards(list) {
    const container = document.getElementById('property-grid');
    if (!container) return;
    container.innerHTML = '';
    
    if (!list || list.length === 0) {
        container.innerHTML = `
            <div class="flex flex-col items-center justify-center py-12 text-center px-6 bg-white rounded-xl border border-gray-100 shadow-sm">
                <span class="material-symbols-outlined text-[48px] text-gray-300 mb-3">location_off</span>
                <h4 class="font-bold text-gray-900 mb-1">No stays found</h4>
                <p class="text-xs text-gray-500 max-w-[200px]">We don't have verified PGs/Flats in this area yet.</p>
            </div>
        `;
        return;
    }
    
    list.forEach(prop => {
        const card = document.createElement('div');
        card.className = 'bg-white rounded-xl overflow-hidden shadow-sm border border-gray-100 hover:shadow-md transition-shadow cursor-pointer mb-4';
        
        const isVerified = prop.isVerified || prop.verified;
        const photoUrl = prop.img || (prop.photos && prop.photos[0]) || 'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=400&q=80';
        const bhkVal = prop.bhk || prop.type || (prop.roomTypes ? prop.roomTypes[0] : 'Stay');
        const priceVal = prop.price || (prop.rentMin ? `₹${prop.rentMin}/mo` : '');
        const furnishingVal = prop.furnishing || (prop.amenities ? prop.amenities.slice(0,2).join(', ') : '');

        card.innerHTML = `
            <div class="relative h-44 bg-gray-100">
                <img src="${photoUrl}" class="w-full h-full object-cover" alt="${prop.title || prop.name}">
                ${isVerified ? '<span class="absolute top-2 left-2 bg-[#18181b] text-white text-[10px] font-semibold px-2 py-0.5 rounded-full flex items-center"><span class="material-symbols-outlined text-[12px] mr-0.5">verified</span>Verified</span>' : ''}
                <button onclick="toggleSaveStay('${prop.id}', event)" class="absolute top-2 right-2 w-8 h-8 rounded-full bg-white/80 backdrop-blur-sm flex items-center justify-center text-gray-500 hover:text-red-500 transition-colors">
                    <span class="material-symbols-outlined text-[18px]" id="heart-${prop.id}">${state.savedStays.includes(prop.id) ? 'favorite' : 'favorite_border'}</span>
                </button>
            </div>
            <div class="p-4">
                <div class="flex items-center justify-between mb-1">
                    <span class="text-[11px] font-semibold uppercase tracking-wider text-[#BA7517]">${bhkVal} ${furnishingVal ? '• ' + furnishingVal : ''}</span>
                    <span class="text-[12px] font-medium text-gray-700 flex items-center"><span class="material-symbols-outlined text-[14px] text-amber-500 mr-0.5">star</span>${prop.rating || '4.8'}</span>
                </div>
                <h3 class="font-semibold text-gray-900 text-body-md truncate">${prop.title || prop.name}</h3>
                <p class="text-[12px] text-gray-500 mb-2 flex items-center"><span class="material-symbols-outlined text-[14px] mr-0.5">location_on</span>${prop.area || prop.address}</p>
                <div class="flex items-center justify-between border-t border-gray-50 pt-3 mt-1">
                    <span class="font-price-sm text-price-sm text-gray-900 font-bold">${priceVal}</span>
                    <span class="text-[11px] text-[#18181b] font-semibold flex items-center">View Details <span class="material-symbols-outlined text-[12px] ml-0.5">chevron_right</span></span>
                </div>
            </div>
        `;
        card.addEventListener('click', (e) => {
            if (e.target.closest('button')) return;
            openPropertyDetail(prop.id);
        });
        container.appendChild(card);
    });
}

// Override toggleSaveStay to wire toggleSave
window.toggleSaveStay = function(propId, event) {
    if (event) event.stopPropagation();
    toggleSave(propId);
};

// ── PROPERTY DETAIL INTEGRATION ───────────────────────────────────────────────

window.openPropertyDetail = async function(propertyId) {
    try {
        const property = await GoTABb.PropertiesAPI.getById(propertyId);
        state.activePropertyId = propertyId;
        
        const detailImg = document.getElementById('detail-img');
        const detailTitle = document.getElementById('detail-title');
        const detailPrice = document.getElementById('detail-price');
        const detailArea = document.getElementById('detail-area');
        const detailBhk = document.getElementById('detail-bhk');
        
        if (detailImg) {
            const photoUrl = (property.photos && property.photos[0]) || property.img || '';
            detailImg.style.backgroundImage = `url('${photoUrl}')`;
        }
        if (detailTitle) detailTitle.innerText = property.name || property.title;
        if (detailArea) detailArea.innerText = property.address || property.area;
        
        const priceStr = property.rentMin ? `₹${property.rentMin}${property.rentMax ? ' - ₹' + property.rentMax : ''}/mo` : (property.price || '');
        if (detailPrice) detailPrice.innerText = priceStr;
        
        const bhkStr = property.type || property.bhk || (property.roomTypes ? property.roomTypes[0] : 'Flat');
        if (detailBhk) detailBhk.innerText = bhkStr;

        // Save active details to wizard Step 1
        state.bountyWizard.location = property.address || property.area;
        state.bountyWizard.propertyLink = `https://www.gotabb.com/stays/${property.id}`;
        
        const wizardLocInput = document.getElementById('bounty-loc-input');
        if (wizardLocInput) wizardLocInput.value = state.bountyWizard.location;
        const wizardLinkInput = document.getElementById('bounty-link-input');
        if (wizardLinkInput) wizardLinkInput.value = state.bountyWizard.propertyLink;
        
        // Update heart icon
        const isSaved = state.savedStays.includes(propertyId);
        updateHeartIcon(isSaved);

        // Update verification badge
        const badgeContainer = document.getElementById('detail-verified-badge');
        if (badgeContainer) {
            badgeContainer.innerHTML = property.isVerified 
                ? '<span class="bg-[#18181b] text-white text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center shadow-sm"><span class="material-symbols-outlined text-[12px] mr-0.5">verified</span>Dude Verified ✓</span>' 
                : '';
        }

        goToScreen('propertyDetail');
    } catch (err) {
        console.error('Could not load property details:', err.message);
        // Fallback to local routing
        goToPropertyDetail(propertyId);
    }
};

window.onDetailHeartClick = async function() {
    if (state.activePropertyId) {
        await toggleSave(state.activePropertyId);
    }
};

window.toggleSave = async function(propertyId) {
    try {
        const result = await GoTABb.PropertiesAPI.toggleSave(propertyId);
        
        const idx = state.savedStays.indexOf(propertyId);
        if (result.saved && idx === -1) {
            state.savedStays.push(propertyId);
        } else if (!result.saved && idx > -1) {
            state.savedStays.splice(idx, 1);
        }
        
        updateHeartIcon(result.saved);
    } catch (err) {
        console.warn('Could not toggle save:', err.message);
    }
};

function updateHeartIcon(isSaved) {
    const detailHeartIcon = document.getElementById('detail-heart-icon');
    if (detailHeartIcon) {
        detailHeartIcon.innerText = isSaved ? 'favorite' : 'favorite_border';
        detailHeartIcon.style.color = isSaved ? '#ba1a1a' : '';
    }
}

// ── BOUNTY WIZARD & MATCHING ──────────────────────────────────────────────────

window.submitBounty = async function() {
    const bountyData = {
        type: (state.bountyWizard.stayType || 'FLAT').toUpperCase(),
        address: state.bountyWizard.location || 'Indiranagar, Bengaluru',
        area: state.selectedArea || 'Indiranagar',
        city: state.selectedCity || 'Bengaluru',
        lat: state.pinnedCoords ? state.pinnedCoords.x / 10 + 12.9 : 12.9716,
        lng: state.pinnedCoords ? state.pinnedCoords.y / 10 + 77.5 : 77.5946,
        budgetMin: 10000,
        budgetMax: 25000,
        depositMax: 50000,
        roomTypes: [state.bountyWizard.preferences.roomType || 'Private Room'],
        amenities: [],
        urgency: 'HIGH',
        moveInDate: state.bountyWizard.timeline.moveInDate || '2026-07-01',
        fee: state.bountyWizard.fee || 399,
    };

    const btn = document.querySelector('[data-screen="bountyStep5"] button');
    const originalText = btn ? btn.innerText : '';
    if (btn) {
        btn.innerText = 'Processing Payment...';
        btn.disabled = true;
    }

    try {
        const result = await GoTABb.openRazorpayCheckout(bountyData);
        state.activeBountyId = result.bounty.id;
        
        goToScreen('bountySuccess');
        
        setTimeout(() => {
            goToScreen('bountyWaiting');
            loadBountyWaiting();
        }, 2000);
        
        watchForDudeAssignment(result.bounty.id);
    } catch (err) {
        if (err.message !== 'Payment cancelled') {
            alert('Payment failed: ' + err.message);
        }
    } finally {
        if (btn) {
            btn.innerText = originalText;
            btn.disabled = false;
        }
    }
};

window.watchForDudeAssignment = function(bountyId) {
    SocketService.watchBounty(bountyId);
    
    // Dude accepted — go to live tracking
    const unsub1 = SocketService.on('seeker:dude_assigned', (data) => {
        if (data.bountyId !== bountyId) return;
        state.assignedDude = data;
        updateWaitingScreen((data.dudeName || 'Rahul S.') + ' is on the way!');
        setTimeout(() => {
            goToScreen('bountyTracking');
            startLiveTracking(bountyId);
        }, 1500);
        unsub1();
    });

    // No Dudes available
    const unsub2 = SocketService.on('seeker:no_dudes_available', (data) => {
        if (data.bountyId !== bountyId) return;
        alert('No Dudes nearby. Try again in a few minutes.');
        unsub2();
    });
};

function updateWaitingScreen(message) {
    const statusDesc = document.getElementById('waiting-bounty-status-desc');
    if (statusDesc) statusDesc.innerText = message;
}

window.loadBountyWaiting = async function() {
    if (!state.activeBountyId) return;
    try {
        const bounty = await GoTABb.BountiesAPI.getById(state.activeBountyId);
        
        const addressEl = document.getElementById('waiting-bounty-address');
        const typeEl = document.getElementById('waiting-bounty-type');
        const feeEl = document.getElementById('waiting-bounty-fee');
        const titleEl = document.getElementById('waiting-bounty-status-title');
        const descEl = document.getElementById('waiting-bounty-status-desc');
        
        if (addressEl) addressEl.innerText = bounty.address || bounty.area || '';
        if (typeEl) typeEl.innerText = (bounty.type || 'Flat') + ' Inspection';
        if (feeEl) feeEl.innerText = `Paid (₹${bounty.fee})`;
        
        if (titleEl) {
            titleEl.innerText = bounty.status === 'OPEN' ? 'Matching with a Dude...' : 'Dude Assigned!';
        }
        if (descEl) {
            descEl.innerText = bounty.status === 'OPEN' 
                ? 'Locating the nearest representative in area...' 
                : `${bounty.dudeName || 'Dude'} is preparing for the inspection.`;
        }
        
        const listContainer = document.getElementById('bounty-list-container');
        const detailContainer = document.getElementById('bounty-waiting-content');
        if (listContainer) listContainer.classList.add('hidden');
        if (detailContainer) detailContainer.classList.remove('hidden');
    } catch (err) {
        console.warn('Could not load waiting bounty details:', err.message);
    }
};

// ── LIVE TRACKING & ESCROW RELEASE ────────────────────────────────────────────

window.startLiveTracking = function(bountyId) {
    state.tracking.useLiveCoords = true;
    
    // Listen for Dude location updates
    SocketService.on('seeker:dude_location', (data) => {
        if (data.bountyId !== bountyId) return;
        
        updateDudeMarker(data.lat, data.lng);
        updateTrackingStatus(`Dude is at ${data.lat.toFixed(4)}, ${data.lng.toFixed(4)}`);
    });

    // Listen for task completion
    SocketService.on('bounty:status_change', (data) => {
        if (data.bountyId !== bountyId) return;
        if (data.status === 'COMPLETED') {
            showApproveButton();
        }
    });
};

function updateDudeMarker(lat, lng) {
    const baseLat = 12.9716;
    const baseLng = 77.5946;
    const scale = 5000;
    
    state.tracking.dudeX = 250 + (lng - baseLng) * scale;
    state.tracking.dudeY = 100 - (lat - baseLat) * scale;
    
    state.tracking.dudeX = Math.max(20, Math.min(355, state.tracking.dudeX));
    state.tracking.dudeY = Math.max(20, Math.min(580, state.tracking.dudeY));
}

function updateTrackingStatus(message) {
    const statusEl = document.querySelector('[data-screen="bountyTracking"] p.text-gray-400 span');
    if (statusEl) {
        statusEl.innerText = message;
    }
}

function showApproveButton() {
    const bottomOverlay = document.querySelector('[data-screen="bountyTracking"] .bg-white.p-4');
    if (bottomOverlay) {
        if (document.getElementById('tracking-view-report-btn')) return;
        
        const btn = document.createElement('button');
        btn.id = 'tracking-view-report-btn';
        btn.onclick = () => goToScreen('dudeReport');
        btn.className = 'w-full bg-[#BA7517] text-white py-3 rounded-xl font-bold text-xs hover:opacity-95 transition-all mt-3 flex items-center justify-center animate-pulse';
        btn.innerHTML = '<span class="material-symbols-outlined mr-2 text-[18px]">verified</span> View Inspection Report';
        bottomOverlay.appendChild(btn);
        
        alert('Dude has completed the inspection! Tap "View Inspection Report" to review.');
    }
}

window.approveBounty = async function() {
    const btn = document.querySelector('[data-screen="bountyApproval"] button');
    const originalText = btn ? btn.innerText : '';
    if (btn) {
        btn.innerText = 'Releasing Escrow...';
        btn.disabled = true;
    }
    
    try {
        const result = await GoTABb.BountiesAPI.release(state.activeBountyId);
        alert('Payment released! ₹' + (result.dudeAmount || '399') + ' transferred successfully.');
        goToScreen('home');
    } catch (err) {
        alert('Could not release escrow: ' + err.message);
    } finally {
        if (btn) {
            btn.innerText = originalText;
            btn.disabled = false;
        }
    }
};

window.raiseBountyDispute = async function() {
    const categorySelect = document.getElementById('dispute-category');
    const descTextarea = document.getElementById('dispute-description');
    
    const category = categorySelect ? categorySelect.value : '';
    const description = descTextarea ? descTextarea.value.trim() : '';
    
    if (!description) {
        alert('Please describe your dispute details');
        return;
    }

    const reason = `[${category}] ${description}`;

    const btn = document.querySelector('[data-screen="dispute"] button');
    const originalText = btn ? btn.innerText : '';
    if (btn) {
        btn.innerText = 'Submitting Dispute...';
        btn.disabled = true;
    }

    try {
        await GoTABb.BountiesAPI.dispute(state.activeBountyId, reason);
        alert('Dispute raised successfully. Refund/Re-inspection review started!');
        goToScreen('home');
    } catch (err) {
        alert('Failed to raise dispute: ' + err.message);
    } finally {
        if (btn) {
            btn.innerText = originalText;
            btn.disabled = false;
        }
    }
};

// ── REAL-TIME CHAT & TYPING ──────────────────────────────────────────────────

window.openChat = async function(bountyId) {
    state.activeChatBountyId = bountyId;
    goToScreen('chat');

    const chatBody = document.getElementById('chat-body-container');
    if (chatBody) {
        chatBody.innerHTML = `
            <div class="flex flex-col items-center justify-center py-20 text-center">
                <div class="w-8 h-8 border-4 border-gray-200 border-t-[#BA7517] rounded-full animate-spin"></div>
                <p class="text-xs text-gray-500 mt-2">Loading chat history...</p>
            </div>
        `;
    }
    
    try {
        const bounty = await GoTABb.BountiesAPI.getById(bountyId);
        
        const chatHeaderName = document.querySelector('[data-screen="chat"] h4');
        if (chatHeaderName) {
            chatHeaderName.innerText = bounty.dudeName || 'Assigned Dude';
        }
        
        if (chatBody) {
            chatBody.innerHTML = '';
            if (bounty.messages && bounty.messages.length > 0) {
                bounty.messages.forEach(msg => {
                    appendMessage(msg.sender === 'SEEKER' ? 'user' : 'dude', msg.content);
                });
            } else {
                appendMessage('dude', 'Hello! I am your assigned representative. Let me know if you want me to inspect anything specific.');
            }
        }
        
        // Listen for new messages
        const unsubMessage = SocketService.on('chat:message', (msg) => {
            if (msg.bountyId !== bountyId) return;
            appendMessage(msg.sender === 'SEEKER' ? 'user' : 'dude', msg.content);
            if (chatBody) chatBody.scrollTop = chatBody.scrollHeight;
        });

        // Typing indicator
        const unsubTyping = SocketService.on('chat:typing', (data) => {
            if (data.bountyId !== bountyId) return;
            showTypingIndicator();
        });

        state.chatUnsubscribe = () => {
            unsubMessage();
            unsubTyping();
        };
    } catch (err) {
        console.warn('Could not load chat:', err.message);
    }
};

function showTypingIndicator() {
    const chatBody = document.getElementById('chat-body-container');
    if (!chatBody || document.getElementById('dude-typing-indicator')) return;

    const typingDiv = document.createElement('div');
    typingDiv.id = 'dude-typing-indicator';
    typingDiv.className = 'flex justify-start mb-3';
    typingDiv.innerHTML = `
        <div class="bg-white px-4 py-3 rounded-2xl rounded-tl-none border border-gray-100 flex space-x-1 items-center">
            <div class="w-1.5 h-1.5 rounded-full bg-gray-400 dot-typing"></div>
            <div class="w-1.5 h-1.5 rounded-full bg-gray-400 dot-typing"></div>
            <div class="w-1.5 h-1.5 rounded-full bg-gray-400 dot-typing"></div>
        </div>
    `;
    chatBody.appendChild(typingDiv);
    chatBody.scrollTop = chatBody.scrollHeight;

    if (state.typingTimeout) clearTimeout(state.typingTimeout);
    state.typingTimeout = setTimeout(() => {
        const indicator = document.getElementById('dude-typing-indicator');
        if (indicator) indicator.remove();
    }, 3000);
}

// ── MY BOUNTIES LIST & INBOX ──────────────────────────────────────────────────

window.goToMyBounties = function() {
    goToScreen('bountyWaiting');
    loadMyBounties();
};

window.loadMyBounties = async function() {
    const listContainer = document.getElementById('bounty-list-container');
    const detailContainer = document.getElementById('bounty-waiting-content');
    if (listContainer) {
        listContainer.innerHTML = `
            <div class="flex flex-col items-center justify-center py-20 text-center">
                <div class="w-8 h-8 border-4 border-gray-200 border-t-[#BA7517] rounded-full animate-spin"></div>
                <p class="text-xs text-gray-500 mt-2">Loading your bounties...</p>
            </div>
        `;
        listContainer.classList.remove('hidden');
    }
    if (detailContainer) detailContainer.classList.add('hidden');
    
    try {
        const { bounties } = await GoTABb.BountiesAPI.getAll();
        renderBountyList(bounties);
    } catch (err) {
        console.warn('Could not load bounties:', err.message);
    }
};

function renderBountyList(bounties) {
    const listContainer = document.getElementById('bounty-list-container');
    if (!listContainer) return;
    listContainer.innerHTML = '';
    
    if (!bounties || bounties.length === 0) {
        listContainer.innerHTML = `
            <div class="flex flex-col items-center justify-center py-12 text-center px-6">
                <span class="material-symbols-outlined text-[48px] text-gray-300 mb-3">assignment_late</span>
                <h4 class="font-bold text-gray-900 mb-1 text-xs">No bounties posted yet</h4>
                <p class="text-[11px] text-gray-500 max-w-[200px]">Create an inspection bounty on any stay page to hire your Dude representative.</p>
            </div>
        `;
        return;
    }
    
    bounties.forEach(bounty => {
        const card = document.createElement('div');
        card.onclick = () => {
            openBountyDetail(bounty.id);
        };
        card.className = 'bg-white rounded-xl shadow-sm border border-gray-100 p-4 cursor-pointer hover:shadow-md transition-shadow relative mb-3';
        
        let statusColor = 'bg-gray-100 text-gray-600';
        if (bounty.status === 'OPEN') statusColor = 'bg-blue-50 text-blue-600 border border-blue-100';
        else if (['ACCEPTED', 'IN_PROGRESS'].includes(bounty.status)) statusColor = 'bg-amber-50 text-amber-600 border border-amber-100';
        else if (bounty.status === 'COMPLETED') statusColor = 'bg-green-50 text-green-600 border border-green-100';
        else if (bounty.status === 'DISPUTED') statusColor = 'bg-red-50 text-red-600 border border-red-100';
        
        card.innerHTML = `
            <div class="flex justify-between items-start mb-2">
                <span class="text-[10px] font-bold px-2 py-0.5 rounded-full ${statusColor}">${bounty.status}</span>
                <span class="text-xs font-bold text-gray-900">₹${bounty.fee || '399'}</span>
            </div>
            <h4 class="font-bold text-gray-900 text-xs mb-0.5">${bounty.area || bounty.city || 'Stay Location'}</h4>
            <p class="text-[11px] text-gray-500 truncate">${bounty.address || ''}</p>
        `;
        listContainer.appendChild(card);
    });
}

window.openBountyDetail = async function(bountyId) {
    state.activeBountyId = bountyId;
    try {
        const bounty = await GoTABb.BountiesAPI.getById(bountyId);
        
        if (['ACCEPTED','IN_PROGRESS'].includes(bounty.status)) {
            SocketService.watchBounty(bountyId);
            startLiveTracking(bountyId);
            goToScreen('bountyTracking');
        } else if (bounty.status === 'COMPLETED') {
            goToScreen('dudeReport');
        } else {
            goToScreen('bountyWaiting');
            loadBountyWaiting();
        }
    } catch (err) {
        alert('Could not open bounty details: ' + err.message);
    }
};

window.loadActiveConversations = async function() {
    try {
        const { bounties } = await GoTABb.BountiesAPI.getAll();
        const listContainer = document.querySelector('[data-screen="messagesList"] .flex-1.overflow-y-auto');
        if (!listContainer) return;
        
        listContainer.innerHTML = '';
        const activeChats = bounties.filter(b => b.status !== 'OPEN');
        
        if (activeChats.length === 0) {
            listContainer.innerHTML = `
                <div class="flex flex-col items-center justify-center py-12 text-center px-6">
                    <span class="material-symbols-outlined text-[48px] text-gray-300 mb-3">chat_bubble_outline</span>
                    <h4 class="font-bold text-gray-900 mb-1 text-xs">No active chats</h4>
                    <p class="text-[11px] text-gray-500 max-w-[200px]">Once a Dude accepts your verification bounty, a secure chat channel will open here.</p>
                </div>
            `;
            return;
        }

        activeChats.forEach(b => {
            const card = document.createElement('div');
            card.onclick = () => {
                openChat(b.id);
            };
            card.className = 'flex bg-white rounded-xl overflow-hidden shadow-sm border border-gray-100 p-3 cursor-pointer items-center justify-between mb-3 hover:shadow-md transition-shadow';
            
            const lastMsg = b.messages && b.messages.length > 0 
                ? b.messages[b.messages.length - 1].content 
                : 'Secure chat channel opened. Ask details...';
                
            card.innerHTML = `
                <div class="flex items-center space-x-3">
                    <img src="dude.jpg" class="w-10 h-10 object-cover object-top rounded-full" alt="Rahul">
                    <div>
                        <h4 class="font-bold text-gray-900 text-xs">${b.dudeName || 'Dude (' + b.status + ')'}</h4>
                        <p class="text-[11px] text-gray-500 truncate max-w-[150px]">${lastMsg}</p>
                    </div>
                </div>
                <span class="text-[9px] text-[#BA7517] font-bold">${b.status}</span>
            `;
            listContainer.appendChild(card);
        });
    } catch (err) {
        console.warn('Could not load conversations:', err.message);
    }
};

// ── PROFILE & USER MANAGEMENT ─────────────────────────────────────────────────

window.loadProfile = async function() {
    const user = GoTABb.Auth.getUser();
    if (user) {
        populateProfileUI(user);
    }
    
    try {
        const fresh = await GoTABb.UsersAPI.getProfile();
        GoTABb.Auth.setUser(fresh);
        populateProfileUI(fresh);
    } catch (err) {
        console.warn('Could not refresh profile:', err.message);
    }
};

function populateProfileUI(user) {
    const initialsEl = document.getElementById('profile-initials');
    const nameEl = document.getElementById('profile-display-name');
    const phoneEl = document.getElementById('profile-display-phone');
    const homeAvatarInitials = document.getElementById('home-avatar-initials');
    
    if (nameEl) nameEl.innerText = user.name || user.fullName || 'No Name Set';
    if (phoneEl) phoneEl.innerText = (user.role || 'SEEKER') + ' • ' + (user.phone || '');
    
    const nameVal = user.name || user.fullName || '';
    const initials = nameVal ? nameVal.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) : 'US';
    if (initialsEl) initialsEl.innerText = initials;
    if (homeAvatarInitials) homeAvatarInitials.innerText = initials;
}

window.handleLogout = async function() {
    try {
        await GoTABb.AuthAPI.logout();
    } catch (err) {
        console.warn('Backend logout failed:', err.message);
    }
    GoTABb.Auth.clear();
    SocketService.disconnect();
    goToScreen('splash');
};

// ── NOTIFICATIONS CENTER INTEGRATION ──────────────────────────────────────────

window.goToNotifications = function() {
    goToScreen('notifications');
    loadNotifications(true);
};

window.loadNotifications = async function(markRead = false) {
    try {
        const { notifications, unreadCount } = await GoTABb.UsersAPI.getNotifications();
        
        updateNotificationBadge(unreadCount);
        renderNotificationList(notifications);
        
        if (markRead && unreadCount > 0) {
            await GoTABb.UsersAPI.markAllRead();
            setTimeout(() => updateNotificationBadge(0), 1000);
        }
    } catch (err) {
        console.warn('Could not load notifications:', err.message);
    }
};

function updateNotificationBadge(unreadCount) {
    const badge = document.getElementById('notif-badge');
    if (badge) {
        if (unreadCount > 0) {
            badge.innerText = unreadCount;
            badge.classList.remove('hidden');
        } else {
            badge.classList.add('hidden');
        }
    }
}

function renderNotificationList(notifications) {
    const container = document.getElementById('notifications-list-container');
    if (!container) return;
    container.innerHTML = '';
    
    if (!notifications || notifications.length === 0) {
        container.innerHTML = `
            <div class="flex flex-col items-center justify-center py-12 text-center px-6">
                <span class="material-symbols-outlined text-[48px] text-gray-300 mb-3">notifications_off</span>
                <h4 class="font-bold text-gray-900 mb-1 text-xs">All caught up!</h4>
                <p class="text-[11px] text-gray-500 max-w-[200px]">No new alerts at the moment.</p>
            </div>
        `;
        return;
    }
    
    notifications.forEach(notif => {
        const item = document.createElement('div');
        item.className = 'bg-white rounded-xl p-3 border border-gray-100 flex space-x-3 items-start cursor-pointer hover:bg-gray-50 mb-3 hover:shadow-sm transition-shadow';
        item.onclick = () => {
            if (notif.bountyId) {
                openBountyDetail(notif.bountyId);
            } else {
                goToScreen('home');
            }
        };
        
        let icon = 'notifications';
        let bgClass = 'bg-[#BA7517]/10 text-[#BA7517]';
        if (notif.title.toLowerCase().includes('message')) {
            icon = 'chat';
            bgClass = 'bg-blue-50 text-blue-500';
        } else if (notif.title.toLowerCase().includes('completed') || notif.title.toLowerCase().includes('assigned')) {
            icon = 'assignment';
            bgClass = 'bg-green-50 text-green-500';
        }
        
        item.innerHTML = `
            <span class="w-8 h-8 rounded-full ${bgClass} flex items-center justify-center shrink-0"><span class="material-symbols-outlined text-[16px]">${icon}</span></span>
            <div class="space-y-0.5">
                <h5 class="text-xs font-bold text-gray-800">${notif.title}</h5>
                <p class="text-[10px] text-gray-400">${notif.message}</p>
                <span class="text-[8px] text-gray-300 block mt-1">${new Date(notif.createdAt).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</span>
            </div>
        `;
        container.appendChild(item);
    });
}
