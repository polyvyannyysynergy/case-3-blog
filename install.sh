#!/bin/bash

echo "Проверка Node.js..."

if ! command -v node &> /dev/null; then
    echo "Node.js не установлен."
    echo ""
    echo "Для macOS установите Node.js одним из способов:"
    echo ""
    echo "1. Скачайте установщик с официального сайта:"
    echo "   https://nodejs.org/"
    echo ""
    echo "2. Или установите через Homebrew (если установлен):"
    echo "   brew install node"
    echo ""
    echo "После установки Node.js запустите:"
    echo "   npm install"
    echo "   npm start"
    exit 1
else
    echo "Node.js найден: $(node --version)"
    echo "npm найден: $(npm --version)"
    echo ""
    echo "Устанавливаю зависимости..."
    npm install
    echo ""
    echo "Зависимости установлены!"
    echo "Запускаю сервер..."
    npm start
fi

