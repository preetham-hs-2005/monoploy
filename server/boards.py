"""Board themes share space types, prices and color groups with the company board."""
from copy import deepcopy

THEMES = {
    "companies": {"name": "Companies", "subtitle": "Global brands. Big deals.", "propertyLabel": "company", "icon": "◆"},
    "f1": {"name": "F1 Circuits", "subtitle": "Own the circuits. Rule the grid.", "propertyLabel": "circuit", "icon": "🏁"},
    "places": {"name": "World Places", "subtitle": "Great cities. Your next destination.", "propertyLabel": "place", "icon": "🌍"},
}

F1 = [
    "Miami", "Las Vegas", "Austin", "Montreal", "Mexico City",
    "São Paulo", "Melbourne", "Shanghai", "Singapore", "Baku", "Jeddah",
    "Bahrain", "Lusail", "Yas Marina", "Hungaroring", "Zandvoort", "Barcelona",
    "Silverstone", "Spa", "Suzuka", "Monza", "Monaco",
]
PLACES = [
    "Tunis", "Cairo", "Bangalore", "Mumbai", "Maldives", "Seoul", "Hong Kong", "Tokyo",
    "Rio de Janeiro", "Buenos Aires", "Mexico City", "Barcelona", "Rome", "Berlin",
    "Melbourne", "Auckland", "Sydney", "Toronto", "Los Angeles", "New York", "London", "Paris",
]
GROUP_COLORS = {
    "brown": "#995137", "light-blue": "#27b7e0", "pink": "#e747a3", "orange": "#f18b24",
    "red": "#e3474e", "yellow": "#f2c327", "green": "#21a575", "dark-blue": "#4369da",
}

def make_board(base, theme="companies"):
    if theme not in THEMES:
        raise ValueError("Choose Companies, F1 Circuits or World Places.")
    board = deepcopy(base)
    properties = [space for space in board if space["type"] == "company"]
    names = F1 if theme == "f1" else PLACES if theme == "places" else None
    for index, space in enumerate(properties):
        space["color"] = GROUP_COLORS[space["group"]]
        if names:
            space["name"] = names[index]
            space["icon"] = "🏁" if theme == "f1" else "⌖"
    extras = {
        "f1": {5: "Safety Car", 15: "Medical Car", 25: "Team Truck", 35: "Cargo Plane", 12: "Wind Tunnel", 28: "Simulator"},
        "places": {5: "Atlantic Rail", 15: "Pacific Rail", 25: "Euro Express", 35: "Orient Express", 12: "Power Grid", 28: "Water Works"},
    }
    for index, name in extras.get(theme, {}).items():
        board[index]["name"] = name
        board[index]["icon"] = "↔" if board[index]["type"] == "railroad" else "ϟ"
    return board
