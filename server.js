const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcrypt');
const session = require('express-session');
const bodyParser = require('body-parser');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const app = express();
const PORT = 3000;

// Middleware
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static('public'));
app.use(session({
  secret: 'secret-key-change-in-production',
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false }
}));

// Инициализация базы данных
const db = new sqlite3.Database('database.db');

db.serialize(() => {
  // Таблица пользователей
  db.run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // Таблица постов
  db.run(`CREATE TABLE IF NOT EXISTS posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    is_public INTEGER DEFAULT 1,
    is_request_only INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  )`);

  // Таблица подписок
  db.run(`CREATE TABLE IF NOT EXISTS subscriptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    follower_id INTEGER NOT NULL,
    following_id INTEGER NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(follower_id, following_id),
    FOREIGN KEY (follower_id) REFERENCES users(id),
    FOREIGN KEY (following_id) REFERENCES users(id)
  )`);

  // Таблица комментариев
  db.run(`CREATE TABLE IF NOT EXISTS comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    post_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    content TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (post_id) REFERENCES posts(id),
    FOREIGN KEY (user_id) REFERENCES users(id)
  )`);

  // Таблица тегов
  db.run(`CREATE TABLE IF NOT EXISTS tags (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT UNIQUE NOT NULL
  )`);

  // Таблица связи постов и тегов
  db.run(`CREATE TABLE IF NOT EXISTS post_tags (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    post_id INTEGER NOT NULL,
    tag_id INTEGER NOT NULL,
    UNIQUE(post_id, tag_id),
    FOREIGN KEY (post_id) REFERENCES posts(id),
    FOREIGN KEY (tag_id) REFERENCES tags(id)
  )`);
});

// Middleware для проверки авторизации
function requireAuth(req, res, next) {
  if (req.session.userId) {
    next();
  } else {
    res.status(401).json({ error: 'Требуется авторизация' });
  }
}

// API Routes

// Регистрация
app.post('/api/register', async (req, res) => {
  const { username, email, password } = req.body;
  
  if (!username || !email || !password) {
    return res.status(400).json({ error: 'Все поля обязательны' });
  }

  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    
    db.run(
      'INSERT INTO users (username, email, password) VALUES (?, ?, ?)',
      [username, email, hashedPassword],
      function(err) {
        if (err) {
          if (err.message.includes('UNIQUE constraint')) {
            return res.status(400).json({ error: 'Пользователь с таким именем или email уже существует' });
          }
          return res.status(500).json({ error: 'Ошибка регистрации' });
        }
        req.session.userId = this.lastID;
        req.session.username = username;
        res.json({ success: true, userId: this.lastID, username });
      }
    );
  } catch (error) {
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

// Вход
app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  
  if (!username || !password) {
    return res.status(400).json({ error: 'Введите имя пользователя и пароль' });
  }

  db.get('SELECT * FROM users WHERE username = ?', [username], async (err, user) => {
    if (err) {
      return res.status(500).json({ error: 'Ошибка сервера' });
    }
    
    if (!user) {
      return res.status(401).json({ error: 'Неверное имя пользователя или пароль' });
    }

    try {
      const match = await bcrypt.compare(password, user.password);
      if (match) {
        req.session.userId = user.id;
        req.session.username = user.username;
        res.json({ success: true, userId: user.id, username: user.username });
      } else {
        res.status(401).json({ error: 'Неверное имя пользователя или пароль' });
      }
    } catch (error) {
      res.status(500).json({ error: 'Ошибка сервера' });
    }
  });
});

// Выход
app.post('/api/logout', (req, res) => {
  req.session.destroy();
  res.json({ success: true });
});

// Получить текущего пользователя
app.get('/api/me', (req, res) => {
  if (req.session.userId) {
    res.json({ userId: req.session.userId, username: req.session.username });
  } else {
    res.status(401).json({ error: 'Не авторизован' });
  }
});

// Создать пост
app.post('/api/posts', requireAuth, (req, res) => {
  const { title, content, isPublic, isRequestOnly, tags } = req.body;
  const userId = req.session.userId;

  if (!title || !content) {
    return res.status(400).json({ error: 'Заголовок и содержание обязательны' });
  }

  db.run(
    'INSERT INTO posts (user_id, title, content, is_public, is_request_only) VALUES (?, ?, ?, ?, ?)',
    [userId, title, content, isPublic ? 1 : 0, isRequestOnly ? 1 : 0],
    function(err) {
      if (err) {
        return res.status(500).json({ error: 'Ошибка создания поста' });
      }
      
      const postId = this.lastID;

      // Добавить теги
      if (tags && tags.length > 0) {
        const tagNames = tags.filter(t => t.trim()).map(t => t.trim().toLowerCase());
        tagNames.forEach(tagName => {
          // Создать или получить тег
          db.run('INSERT OR IGNORE INTO tags (name) VALUES (?)', [tagName], function() {
            db.get('SELECT id FROM tags WHERE name = ?', [tagName], (err, tag) => {
              if (tag) {
                db.run('INSERT OR IGNORE INTO post_tags (post_id, tag_id) VALUES (?, ?)', [postId, tag.id]);
              }
            });
          });
        });
      }

      res.json({ success: true, postId });
    }
  );
});

// Получить посты (публичные и от подписок)
app.get('/api/posts', (req, res) => {
  const userId = req.session.userId;
  
  // Получить публичные посты и посты от подписок
  let query = `
    SELECT DISTINCT p.*, u.username, 
           GROUP_CONCAT(DISTINCT t.name) as tags
    FROM posts p
    JOIN users u ON p.user_id = u.id
    LEFT JOIN post_tags pt ON p.id = pt.post_id
    LEFT JOIN tags t ON pt.tag_id = t.id
    WHERE (p.is_public = 1 AND p.is_request_only = 0)
  `;

  if (userId) {
    query += ` OR (p.user_id IN (SELECT following_id FROM subscriptions WHERE follower_id = ?))
               OR (p.user_id = ?)`;
    query += ` GROUP BY p.id ORDER BY p.created_at DESC`;
    db.all(query, [userId, userId], (err, posts) => {
      if (err) {
        return res.status(500).json({ error: 'Ошибка получения постов' });
      }
      res.json(posts);
    });
  } else {
    query += ` GROUP BY p.id ORDER BY p.created_at DESC`;
    db.all(query, [], (err, posts) => {
      if (err) {
        return res.status(500).json({ error: 'Ошибка получения постов' });
      }
      res.json(posts);
    });
  }
});

// Получить посты пользователя
app.get('/api/posts/user/:userId', (req, res) => {
  const { userId } = req.params;
  const currentUserId = req.session.userId;

  let query = `
    SELECT p.*, u.username,
           GROUP_CONCAT(DISTINCT t.name) as tags
    FROM posts p
    JOIN users u ON p.user_id = u.id
    LEFT JOIN post_tags pt ON p.id = pt.post_id
    LEFT JOIN tags t ON pt.tag_id = t.id
    WHERE p.user_id = ?
  `;

  // Если не автор и не подписчик, показывать только публичные
  if (currentUserId != userId) {
    query += ` AND (p.is_public = 1 AND p.is_request_only = 0)`;
    if (currentUserId) {
      query += ` OR (p.user_id IN (SELECT following_id FROM subscriptions WHERE follower_id = ?))`;
      query += ` GROUP BY p.id ORDER BY p.created_at DESC`;
      db.all(query, [userId, currentUserId], (err, posts) => {
        if (err) return res.status(500).json({ error: 'Ошибка получения постов' });
        res.json(posts);
      });
      return;
    }
  }

  query += ` GROUP BY p.id ORDER BY p.created_at DESC`;
  db.all(query, [userId], (err, posts) => {
    if (err) return res.status(500).json({ error: 'Ошибка получения постов' });
    res.json(posts);
  });
});

// Получить пост по ID (для "только по запросу")
app.get('/api/posts/:id', (req, res) => {
  const { id } = req.params;
  const userId = req.session.userId;

  db.get(`
    SELECT p.*, u.username,
           GROUP_CONCAT(DISTINCT t.name) as tags
    FROM posts p
    JOIN users u ON p.user_id = u.id
    LEFT JOIN post_tags pt ON p.id = pt.post_id
    LEFT JOIN tags t ON pt.tag_id = t.id
    WHERE p.id = ?
    GROUP BY p.id
  `, [id], (err, post) => {
    if (err) {
      return res.status(500).json({ error: 'Ошибка получения поста' });
    }
    
    if (!post) {
      return res.status(404).json({ error: 'Пост не найден' });
    }

    // Проверка доступа
    if (post.is_request_only && post.user_id != userId) {
      // Проверяем подписку
      if (!userId) {
        return res.status(403).json({ error: 'Доступ запрещен' });
      }
      db.get('SELECT * FROM subscriptions WHERE follower_id = ? AND following_id = ?', 
        [userId, post.user_id], (err, sub) => {
        if (!sub) {
          return res.status(403).json({ error: 'Доступ разрешен только подписчикам' });
        }
        res.json(post);
      });
    } else {
      res.json(post);
    }
  });
});

// Редактировать пост
app.put('/api/posts/:id', requireAuth, (req, res) => {
  const { id } = req.params;
  const { title, content, isPublic, isRequestOnly, tags } = req.body;
  const userId = req.session.userId;

  // Проверка владельца
  db.get('SELECT user_id FROM posts WHERE id = ?', [id], (err, post) => {
    if (err || !post) {
      return res.status(404).json({ error: 'Пост не найден' });
    }
    
    if (post.user_id != userId) {
      return res.status(403).json({ error: 'Нет доступа к редактированию' });
    }

    db.run(
      'UPDATE posts SET title = ?, content = ?, is_public = ?, is_request_only = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [title, content, isPublic ? 1 : 0, isRequestOnly ? 1 : 0, id],
      function(err) {
        if (err) {
          return res.status(500).json({ error: 'Ошибка обновления поста' });
        }

        // Обновить теги
        db.run('DELETE FROM post_tags WHERE post_id = ?', [id], () => {
          if (tags && tags.length > 0) {
            const tagNames = tags.filter(t => t.trim()).map(t => t.trim().toLowerCase());
            tagNames.forEach(tagName => {
              db.run('INSERT OR IGNORE INTO tags (name) VALUES (?)', [tagName], function() {
                db.get('SELECT id FROM tags WHERE name = ?', [tagName], (err, tag) => {
                  if (tag) {
                    db.run('INSERT OR IGNORE INTO post_tags (post_id, tag_id) VALUES (?, ?)', [id, tag.id]);
                  }
                });
              });
            });
          }
        });

        res.json({ success: true });
      }
    );
  });
});

// Удалить пост
app.delete('/api/posts/:id', requireAuth, (req, res) => {
  const { id } = req.params;
  const userId = req.session.userId;

  db.get('SELECT user_id FROM posts WHERE id = ?', [id], (err, post) => {
    if (err || !post) {
      return res.status(404).json({ error: 'Пост не найден' });
    }
    
    if (post.user_id != userId) {
      return res.status(403).json({ error: 'Нет доступа к удалению' });
    }

    db.run('DELETE FROM post_tags WHERE post_id = ?', [id], () => {
      db.run('DELETE FROM comments WHERE post_id = ?', [id], () => {
        db.run('DELETE FROM posts WHERE id = ?', [id], (err) => {
          if (err) {
            return res.status(500).json({ error: 'Ошибка удаления поста' });
          }
          res.json({ success: true });
        });
      });
    });
  });
});

// Подписаться на пользователя
app.post('/api/subscribe/:userId', requireAuth, (req, res) => {
  const { userId } = req.params;
  const followerId = req.session.userId;

  if (followerId == userId) {
    return res.status(400).json({ error: 'Нельзя подписаться на себя' });
  }

  db.run(
    'INSERT OR IGNORE INTO subscriptions (follower_id, following_id) VALUES (?, ?)',
    [followerId, userId],
    function(err) {
      if (err) {
        return res.status(500).json({ error: 'Ошибка подписки' });
      }
      res.json({ success: true });
    }
  );
});

// Отписаться от пользователя
app.post('/api/unsubscribe/:userId', requireAuth, (req, res) => {
  const { userId } = req.params;
  const followerId = req.session.userId;

  db.run(
    'DELETE FROM subscriptions WHERE follower_id = ? AND following_id = ?',
    [followerId, userId],
    function(err) {
      if (err) {
        return res.status(500).json({ error: 'Ошибка отписки' });
      }
      res.json({ success: true });
    }
  );
});

// Проверить подписку
app.get('/api/subscribe/:userId', requireAuth, (req, res) => {
  const { userId } = req.params;
  const followerId = req.session.userId;

  db.get(
    'SELECT * FROM subscriptions WHERE follower_id = ? AND following_id = ?',
    [followerId, userId],
    (err, subscription) => {
      if (err) {
        return res.status(500).json({ error: 'Ошибка проверки подписки' });
      }
      res.json({ subscribed: !!subscription });
    }
  );
});

// Получить список пользователей
app.get('/api/users', (req, res) => {
  db.all('SELECT id, username, created_at FROM users ORDER BY username', [], (err, users) => {
    if (err) {
      return res.status(500).json({ error: 'Ошибка получения пользователей' });
    }
    res.json(users);
  });
});

// Добавить комментарий
app.post('/api/posts/:id/comments', requireAuth, (req, res) => {
  const { id } = req.params;
  const { content } = req.body;
  const userId = req.session.userId;

  if (!content) {
    return res.status(400).json({ error: 'Комментарий не может быть пустым' });
  }

  db.run(
    'INSERT INTO comments (post_id, user_id, content) VALUES (?, ?, ?)',
    [id, userId, content],
    function(err) {
      if (err) {
        return res.status(500).json({ error: 'Ошибка добавления комментария' });
      }
      res.json({ success: true, commentId: this.lastID });
    }
  );
});

// Получить комментарии поста
app.get('/api/posts/:id/comments', (req, res) => {
  const { id } = req.params;

  db.all(`
    SELECT c.*, u.username
    FROM comments c
    JOIN users u ON c.user_id = u.id
    WHERE c.post_id = ?
    ORDER BY c.created_at ASC
  `, [id], (err, comments) => {
    if (err) {
      return res.status(500).json({ error: 'Ошибка получения комментариев' });
    }
    res.json(comments);
  });
});

// Получить все теги
app.get('/api/tags', (req, res) => {
  db.all('SELECT * FROM tags ORDER BY name', [], (err, tags) => {
    if (err) {
      return res.status(500).json({ error: 'Ошибка получения тегов' });
    }
    res.json(tags);
  });
});

// Получить посты по тегу
app.get('/api/posts/tag/:tagName', (req, res) => {
  const { tagName } = req.params;
  const userId = req.session.userId;

  let query = `
    SELECT DISTINCT p.*, u.username,
           GROUP_CONCAT(DISTINCT t.name) as tags
    FROM posts p
    JOIN users u ON p.user_id = u.id
    JOIN post_tags pt ON p.id = pt.post_id
    JOIN tags t ON pt.tag_id = t.id
    WHERE t.name = ? AND (p.is_public = 1 AND p.is_request_only = 0)
  `;

  if (userId) {
    query += ` OR (p.user_id IN (SELECT following_id FROM subscriptions WHERE follower_id = ?))
               OR (p.user_id = ?)`;
    query += ` GROUP BY p.id ORDER BY p.created_at DESC`;
    db.all(query, [tagName, userId, userId], (err, posts) => {
      if (err) return res.status(500).json({ error: 'Ошибка получения постов' });
      res.json(posts);
    });
  } else {
    query += ` GROUP BY p.id ORDER BY p.created_at DESC`;
    db.all(query, [tagName], (err, posts) => {
      if (err) return res.status(500).json({ error: 'Ошибка получения постов' });
      res.json(posts);
    });
  }
});

app.listen(PORT, () => {
  console.log(`Сервер запущен на http://localhost:${PORT}`);
});

