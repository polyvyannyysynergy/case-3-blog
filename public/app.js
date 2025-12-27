let currentUser = null;
let editingPostId = null;

// Проверка авторизации при загрузке
window.addEventListener('DOMContentLoaded', () => {
    checkAuth();
});

async function checkAuth() {
    try {
        const response = await fetch('/api/me');
        if (response.ok) {
            const user = await response.json();
            currentUser = user;
            showMainContent();
            loadUsers();
            loadTags();
            loadPosts();
        } else {
            showAuthSection();
        }
    } catch (error) {
        console.error('Ошибка проверки авторизации:', error);
        showAuthSection();
    }
}

function showAuthSection() {
    document.getElementById('authSection').style.display = 'block';
    document.getElementById('mainContent').style.display = 'none';
    document.getElementById('navLinks').style.display = 'flex';
    document.getElementById('userInfo').style.display = 'none';
}

function showMainContent() {
    document.getElementById('authSection').style.display = 'none';
    document.getElementById('mainContent').style.display = 'grid';
    document.getElementById('navLinks').style.display = 'none';
    document.getElementById('userInfo').style.display = 'flex';
    document.getElementById('usernameDisplay').textContent = currentUser.username;
}

function showLogin(event) {
    document.getElementById('loginForm').style.display = 'block';
    document.getElementById('registerForm').style.display = 'none';
    document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
    if (event && event.target) {
        event.target.classList.add('active');
    } else {
        document.querySelectorAll('.tab-btn')[0].classList.add('active');
    }
    document.getElementById('authError').textContent = '';
    document.getElementById('regError').textContent = '';
}

function showRegister(event) {
    document.getElementById('registerForm').style.display = 'block';
    document.getElementById('loginForm').style.display = 'none';
    document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
    if (event && event.target) {
        event.target.classList.add('active');
    } else {
        document.querySelectorAll('.tab-btn')[1].classList.add('active');
    }
    document.getElementById('authError').textContent = '';
    document.getElementById('regError').textContent = '';
}

async function handleLogin(event) {
    event.preventDefault();
    const username = document.getElementById('loginUsername').value;
    const password = document.getElementById('loginPassword').value;

    try {
        const response = await fetch('/api/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });

        const data = await response.json();

        if (response.ok) {
            currentUser = data;
            showMainContent();
            loadUsers();
            loadTags();
            loadPosts();
        } else {
            document.getElementById('authError').textContent = data.error;
        }
    } catch (error) {
        document.getElementById('authError').textContent = 'Ошибка соединения с сервером';
    }
}

async function handleRegister(event) {
    event.preventDefault();
    const username = document.getElementById('regUsername').value;
    const email = document.getElementById('regEmail').value;
    const password = document.getElementById('regPassword').value;

    try {
        const response = await fetch('/api/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, email, password })
        });

        const data = await response.json();

        if (response.ok) {
            currentUser = data;
            showMainContent();
            loadUsers();
            loadTags();
            loadPosts();
        } else {
            document.getElementById('regError').textContent = data.error;
        }
    } catch (error) {
        document.getElementById('regError').textContent = 'Ошибка соединения с сервером';
    }
}

async function logout() {
    try {
        await fetch('/api/logout', { method: 'POST' });
        currentUser = null;
        showAuthSection();
        document.getElementById('postsContainer').innerHTML = '';
    } catch (error) {
        console.error('Ошибка выхода:', error);
    }
}

async function loadUsers() {
    try {
        const response = await fetch('/api/users');
        const users = await response.json();
        
        const usersList = document.getElementById('usersList');
        usersList.innerHTML = '';
        
        users.forEach(user => {
            if (user.id !== currentUser.userId) {
                const userDiv = document.createElement('div');
                userDiv.className = 'user-item';
                userDiv.innerHTML = `
                    <span>${user.username}</span>
                    <button class="btn-subscribe" onclick="toggleSubscribe(${user.id}, this)">Подписаться</button>
                `;
                usersList.appendChild(userDiv);
                
                // Проверить статус подписки
                checkSubscription(user.id, userDiv.querySelector('button'));
            }
        });
    } catch (error) {
        console.error('Ошибка загрузки пользователей:', error);
    }
}

async function checkSubscription(userId, button) {
    try {
        const response = await fetch(`/api/subscribe/${userId}`);
        const data = await response.json();
        if (data.subscribed) {
            button.textContent = 'Отписаться';
            button.style.background = 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)';
        }
    } catch (error) {
        console.error('Ошибка проверки подписки:', error);
    }
}

async function toggleSubscribe(userId, button) {
    const isSubscribed = button.textContent === 'Отписаться';
    
    try {
        const endpoint = isSubscribed ? `/api/unsubscribe/${userId}` : `/api/subscribe/${userId}`;
        const response = await fetch(endpoint, { method: 'POST' });
        
        if (response.ok) {
            if (isSubscribed) {
                button.textContent = 'Подписаться';
                button.style.background = '';
            } else {
                button.textContent = 'Отписаться';
                button.style.background = 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)';
            }
            loadPosts();
        }
    } catch (error) {
        console.error('Ошибка подписки:', error);
    }
}

async function loadTags() {
    try {
        const response = await fetch('/api/tags');
        const tags = await response.json();
        
        const tagsList = document.getElementById('tagsList');
        tagsList.innerHTML = '';
        
        tags.forEach(tag => {
            const tagDiv = document.createElement('div');
            tagDiv.className = 'tag-item';
            tagDiv.textContent = `#${tag.name}`;
            tagDiv.onclick = () => loadPostsByTag(tag.name);
            tagsList.appendChild(tagDiv);
        });
    } catch (error) {
        console.error('Ошибка загрузки тегов:', error);
    }
}

async function loadPosts() {
    const sortType = document.getElementById('sortSelect').value;
    
    try {
        let response;
        if (sortType === 'tags') {
            // Показать все посты с сортировкой по тегам
            response = await fetch('/api/posts');
        } else {
            response = await fetch('/api/posts');
        }
        
        let posts = await response.json();
        
        // Сортировка
        if (sortType === 'oldest') {
            posts.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
        } else {
            posts.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
        }
        
        displayPosts(posts);
    } catch (error) {
        console.error('Ошибка загрузки постов:', error);
    }
}

async function loadPostsByTag(tagName) {
    try {
        const response = await fetch(`/api/posts/tag/${tagName}`);
        const posts = await response.json();
        displayPosts(posts);
    } catch (error) {
        console.error('Ошибка загрузки постов по тегу:', error);
    }
}

function displayPosts(posts) {
    const container = document.getElementById('postsContainer');
    
    if (posts.length === 0) {
        container.innerHTML = '<p style="text-align: center; color: #6b7280; padding: 2rem;">Нет постов для отображения</p>';
        return;
    }
    
    container.innerHTML = '';
    
    posts.forEach((post, index) => {
        const postCard = createPostCard(post);
        postCard.style.animationDelay = `${index * 0.1}s`;
        container.appendChild(postCard);
    });
}

function createPostCard(post) {
    const card = document.createElement('div');
    card.className = 'post-card';
    
    const tags = post.tags ? post.tags.split(',').map(t => t.trim()) : [];
    const isOwner = currentUser && post.user_id === currentUser.userId;
    
    card.innerHTML = `
        <div class="post-header">
            <div>
                <span class="post-author">@${post.username}</span>
                <span class="post-date">${formatDate(post.created_at)}</span>
            </div>
            ${post.is_request_only ? '<span style="color: orange;">🔒 Только по запросу</span>' : ''}
            ${!post.is_public ? '<span style="color: red;">🔒 Приватный</span>' : ''}
        </div>
        <h3 class="post-title">${escapeHtml(post.title)}</h3>
        <div class="post-content">${escapeHtml(post.content)}</div>
        ${tags.length > 0 ? `
            <div class="post-tags">
                ${tags.map(tag => `<span class="tag" onclick="loadPostsByTag('${tag}')">#${tag}</span>`).join('')}
            </div>
        ` : ''}
        <div class="post-actions">
            ${isOwner ? `
                <button class="btn-edit" onclick="editPost(${post.id})">✏️ Редактировать</button>
                <button class="btn-delete" onclick="deletePost(${post.id})">🗑️ Удалить</button>
            ` : ''}
            <button class="btn-comment" onclick="toggleComments(${post.id})">💬 Комментарии</button>
        </div>
        <div id="comments-${post.id}" class="comments-section" style="display: none;"></div>
    `;
    
    return card;
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function formatDate(dateString) {
    const date = new Date(dateString);
    return date.toLocaleString('ru-RU');
}

function showCreatePost() {
    editingPostId = null;
    document.getElementById('modalTitle').textContent = 'Создать пост';
    document.getElementById('postForm').reset();
    document.getElementById('postIsPublic').checked = true;
    document.getElementById('postIsRequestOnly').checked = false;
    document.getElementById('postModal').style.display = 'block';
}

async function handlePostSubmit(event) {
    event.preventDefault();
    
    const title = document.getElementById('postTitle').value;
    const content = document.getElementById('postContent').value;
    const isPublic = document.getElementById('postIsPublic').checked;
    const isRequestOnly = document.getElementById('postIsRequestOnly').checked;
    const tagsInput = document.getElementById('postTags').value;
    const tags = tagsInput.split(',').map(t => t.trim()).filter(t => t);
    
    const url = editingPostId ? `/api/posts/${editingPostId}` : '/api/posts';
    const method = editingPostId ? 'PUT' : 'POST';
    
    try {
        const response = await fetch(url, {
            method: method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title, content, isPublic, isRequestOnly, tags })
        });
        
        if (response.ok) {
            closePostModal();
            loadPosts();
            loadTags();
        } else {
            alert('Ошибка сохранения поста');
        }
    } catch (error) {
        console.error('Ошибка сохранения поста:', error);
        alert('Ошибка соединения с сервером');
    }
}

function closePostModal() {
    document.getElementById('postModal').style.display = 'none';
    editingPostId = null;
}

async function editPost(postId) {
    try {
        const response = await fetch(`/api/posts/${postId}`);
        const post = await response.json();
        
        editingPostId = postId;
        document.getElementById('modalTitle').textContent = 'Редактировать пост';
        document.getElementById('postTitle').value = post.title;
        document.getElementById('postContent').value = post.content;
        document.getElementById('postIsPublic').checked = post.is_public === 1;
        document.getElementById('postIsRequestOnly').checked = post.is_request_only === 1;
        document.getElementById('postTags').value = post.tags || '';
        document.getElementById('postModal').style.display = 'block';
    } catch (error) {
        console.error('Ошибка загрузки поста:', error);
        alert('Ошибка загрузки поста');
    }
}

async function deletePost(postId) {
    if (!confirm('Вы уверены, что хотите удалить этот пост?')) {
        return;
    }
    
    try {
        const response = await fetch(`/api/posts/${postId}`, { method: 'DELETE' });
        
        if (response.ok) {
            loadPosts();
        } else {
            alert('Ошибка удаления поста');
        }
    } catch (error) {
        console.error('Ошибка удаления поста:', error);
        alert('Ошибка соединения с сервером');
    }
}

async function toggleComments(postId) {
    const commentsSection = document.getElementById(`comments-${postId}`);
    
    if (commentsSection.style.display === 'none') {
        commentsSection.style.display = 'block';
        await loadComments(postId);
    } else {
        commentsSection.style.display = 'none';
    }
}

async function loadComments(postId) {
    try {
        const response = await fetch(`/api/posts/${postId}/comments`);
        const comments = await response.json();
        
        const commentsSection = document.getElementById(`comments-${postId}`);
        let html = '';
        
        if (comments.length > 0) {
            html = comments.map(comment => `
                <div class="comment">
                    <div class="comment-author">@${comment.username}</div>
                    <div class="comment-content">${escapeHtml(comment.content)}</div>
                    <div class="post-date">${formatDate(comment.created_at)}</div>
                </div>
            `).join('');
        }
        
        html += `
            <div class="comment-form">
                <textarea id="comment-${postId}" placeholder="Написать комментарий..." rows="3"></textarea>
                <button class="btn-primary" onclick="addComment(${postId})">Отправить</button>
            </div>
        `;
        
        commentsSection.innerHTML = html;
    } catch (error) {
        console.error('Ошибка загрузки комментариев:', error);
    }
}

async function addComment(postId) {
    const content = document.getElementById(`comment-${postId}`).value;
    
    if (!content.trim()) {
        alert('Комментарий не может быть пустым');
        return;
    }
    
    try {
        const response = await fetch(`/api/posts/${postId}/comments`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ content })
        });
        
        if (response.ok) {
            document.getElementById(`comment-${postId}`).value = '';
            await loadComments(postId);
        } else {
            alert('Ошибка добавления комментария');
        }
    } catch (error) {
        console.error('Ошибка добавления комментария:', error);
        alert('Ошибка соединения с сервером');
    }
}

// Закрыть модальное окно при клике вне его
window.onclick = function(event) {
    const modal = document.getElementById('postModal');
    if (event.target === modal) {
        closePostModal();
    }
}

