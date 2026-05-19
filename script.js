document.addEventListener('DOMContentLoaded', () => {
    // --- JSONBin API Config ---
    const JSONBIN_URL = 'https://api.jsonbin.io/v3/b';
    const JSONBIN_MASTER_KEY = '$2a$10$w858h30yA.9wz3xLgP13U.Kx840sY754P2x9n3Z44q97800762y0O'; // 替换为真实的 Master Key
    const JSONBIN_ACCESS_KEY = '$2a$10$8g4y14h7v4034Z3/Z/uB4.v829/X0/L0/3q17424K/n07X381/A46'; // 替换为真实的 Access Key
    let JSONBIN_BIN_ID = localStorage.getItem('dayandday_bin_id') || '67c7cf59acd3cb34a815a519'; // 预先创建好的空 BIN_ID

    // 内存中的数据缓存
    let cachedData = {};

    // --- State ---
    const STORAGE_KEY = 'dayandday_data';
    let currentDate = new Date(); // 日历当前显示的月份
    let selectedDateStr = ''; // 用户当前选中的日期 (YYYY-MM-DD)
    let currentWeightUnit = localStorage.getItem('dayandday_unit') || 'kg'; // 默认 kg
    
    // 内联编辑状态
    let editingTodoId = null;
    let editingMealId = null;
    let editingActivityId = null;

    // 图表实例
    let weightChartInstance = null;
    let sleepChartInstance = null;

    // --- DOM Elements ---
    const globalLoading = document.getElementById('global-loading');
    const calendarMonthYear = document.getElementById('calendar-month-year');
    const calendarDays = document.getElementById('calendar-days');
    const prevMonthBtn = document.getElementById('prev-month');
    const nextMonthBtn = document.getElementById('next-month');
    const todayBtn = document.getElementById('today-btn');

    const currentDateTitle = document.getElementById('current-date-title');
    const todoDateDisplay = document.getElementById('todo-date-display');
    
    // Todos
    const todoInput = document.getElementById('todo-input');
    const addTodoBtn = document.getElementById('add-todo');
    const todoList = document.getElementById('todo-list');

    // Inputs & Displays
    const weightInput = document.getElementById('weight-input');
    const saveWeightBtn = document.getElementById('save-weight');
    const deleteWeightBtn = document.getElementById('delete-weight');
    const weightDisplay = document.getElementById('weight-display');

    const sleepTimeInput = document.getElementById('sleep-time');
    const wakeTimeInput = document.getElementById('wake-time');
    const saveSleepBtn = document.getElementById('save-sleep');
    const deleteSleepBtn = document.getElementById('delete-sleep');
    const sleepDisplay = document.getElementById('sleep-display');

    const unitKgBtn = document.getElementById('unit-kg-btn');
    const unitJinBtn = document.getElementById('unit-jin-btn');

    const mealTimeInput = document.getElementById('meal-time');
    const mealFoodInput = document.getElementById('meal-food');
    const addMealBtn = document.getElementById('add-meal');
    const mealList = document.getElementById('meal-list');

    const activityInput = document.getElementById('activity-input');
    const addActivityBtn = document.getElementById('add-activity');
    const activityList = document.getElementById('activity-list');

    // History Modal
    const viewHistoryBtn = document.getElementById('view-history-btn');
    const closeModalBtn = document.getElementById('close-modal-btn');
    const historyModal = document.getElementById('history-modal');
    const historyList = document.getElementById('history-list');

    // --- Init ---
    init();

    async function init() {
        // 从云端加载数据
        await loadDataFromCloud();

        // 设置默认为今天
        const today = new Date();
        selectedDateStr = formatDate(today);
        currentDate = new Date(today.getFullYear(), today.getMonth(), 1);
        
        // 绑定事件
        prevMonthBtn.addEventListener('click', () => changeMonth(-1));
        nextMonthBtn.addEventListener('click', () => changeMonth(1));
        todayBtn.addEventListener('click', () => {
            const t = new Date();
            selectedDateStr = formatDate(t);
            currentDate = new Date(t.getFullYear(), t.getMonth(), 1);
            updateAll();
        });

        // 保存/添加 按钮事件
        saveWeightBtn.addEventListener('click', saveWeight);
        deleteWeightBtn.addEventListener('click', deleteWeight);
        addTodoBtn.addEventListener('click', addTodo);
        saveSleepBtn.addEventListener('click', saveSleep);
        deleteSleepBtn.addEventListener('click', deleteSleep);
        addMealBtn.addEventListener('click', addMeal);
        addActivityBtn.addEventListener('click', addActivity);

        // 历史弹窗事件
        viewHistoryBtn.addEventListener('click', openHistoryModal);
        closeModalBtn.addEventListener('click', closeHistoryModal);
        historyModal.addEventListener('click', (e) => {
            if (e.target === historyModal) closeHistoryModal();
        });

        // 自动收起原生选择器弹窗（时间、数字）
        document.querySelectorAll('input[type="time"], input[type="number"]').forEach(input => {
            // 当用户选定值（触发 change）时自动失去焦点，收起原生弹窗
            input.addEventListener('change', function() {
                this.blur();
            });
            // 针对回车键也自动收起
            input.addEventListener('keydown', function(e) {
                if (e.key === 'Enter') {
                    this.blur();
                }
            });
        });

        // 初始化单位按钮状态
        if (currentWeightUnit === 'jin') {
            unitJinBtn.classList.add('active');
            unitKgBtn.classList.remove('active');
        } else {
            unitKgBtn.classList.add('active');
            unitJinBtn.classList.remove('active');
        }

        // 单位切换事件
        unitKgBtn.addEventListener('click', () => switchUnit('kg'));
        unitJinBtn.addEventListener('click', () => switchUnit('jin'));

        updateAll();
    }

    function switchUnit(unit) {
        if (currentWeightUnit === unit) return;
        currentWeightUnit = unit;
        localStorage.setItem('dayandday_unit', unit);
        
        if (unit === 'kg') {
            unitKgBtn.classList.add('active');
            unitJinBtn.classList.remove('active');
        } else {
            unitJinBtn.classList.add('active');
            unitKgBtn.classList.remove('active');
        }
        
        updateAll(); // 重新渲染页面数据和图表
    }

    // --- Utils ---
    function formatDate(date) {
        const yyyy = date.getFullYear();
        const mm = String(date.getMonth() + 1).padStart(2, '0');
        const dd = String(date.getDate()).padStart(2, '0');
        return `${yyyy}-${mm}-${dd}`;
    }

    function formatDisplayDate(dateStr) {
        const parts = dateStr.split('-');
        return `${parts[0]}年${parseInt(parts[1])}月${parseInt(parts[2])}日`;
    }

    function calculateSleepDuration(start, end) {
        if (!start || !end) return null;
        let [startH, startM] = start.split(':').map(Number);
        let [endH, endM] = end.split(':').map(Number);
        
        let startMin = startH * 60 + startM;
        let endMin = endH * 60 + endM;
        
        // 跨天处理 (例如 23:00 入睡，07:00 起床)
        if (endMin < startMin) {
            endMin += 24 * 60;
        }
        
        return ((endMin - startMin) / 60).toFixed(1);
    }

    // 时间字符串转为小时浮点数 (如 "23:30" -> 23.5)
    // 对于跨天的入睡时间 (如 22:00)，如果需要在一个连续坐标轴展示，
    // 我们约定：晚上入睡(>12:00)用负数或早于0点表示，这里为了简单图表展示，
    // 将入睡时间 > 12:00 的减去 24，比如 23:00 变成 -1.0。这样 -1.0 到 7.0 看起来是正常的。
    function timeToFloat(timeStr, isStart = false) {
        if (!timeStr) return null;
        const [h, m] = timeStr.split(':').map(Number);
        let floatTime = h + m / 60;
        if (isStart && floatTime > 12) {
            floatTime -= 24; // 昨晚 23:00 -> -1.0
        }
        return parseFloat(floatTime.toFixed(2));
    }

    // 将浮点时间格式化回字符串用于 tooltip
    function floatToTime(floatTime) {
        if (floatTime === null || isNaN(floatTime)) return '';
        let h = Math.floor(floatTime);
        if (h < 0) h += 24; // 恢复正常小时
        const m = Math.round((floatTime - Math.floor(floatTime)) * 60);
        return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }

    // --- JSONBin API Functions ---
    async function loadDataFromCloud() {
        showLoading();
        try {
            // 如果 localStorage 里有以前的旧数据，并且云端是空的，可以考虑做一次数据迁移。
            // 这里为了简单，我们优先读取云端，如果云端失败或为空，再退回本地
            const response = await fetch(`${JSONBIN_URL}/${JSONBIN_BIN_ID}`, {
                method: 'GET',
                headers: {
                    'X-Access-Key': JSONBIN_ACCESS_KEY
                }
            });
            if (response.ok) {
                const json = await response.json();
                cachedData = json.record || {};
            } else {
                console.error('Failed to load from cloud, fallback to local');
                loadDataFromLocal();
            }
        } catch (error) {
            console.error('Error loading data:', error);
            loadDataFromLocal();
        } finally {
            hideLoading();
        }
    }

    async function saveDataToCloud() {
        showLoading();
        try {
            const response = await fetch(`${JSONBIN_URL}/${JSONBIN_BIN_ID}`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Master-Key': JSONBIN_MASTER_KEY
                },
                body: JSON.stringify(cachedData)
            });
            if (!response.ok) {
                console.error('Failed to save to cloud');
            } else {
                // 保存成功后也顺便备份一份在本地
                localStorage.setItem(STORAGE_KEY, JSON.stringify(cachedData));
            }
        } catch (error) {
            console.error('Error saving data:', error);
        } finally {
            hideLoading();
        }
    }

    function loadDataFromLocal() {
        const stored = localStorage.getItem(STORAGE_KEY);
        cachedData = stored ? JSON.parse(stored) : {};
    }

    function showLoading() {
        if (globalLoading) globalLoading.classList.add('active');
    }

    function hideLoading() {
        if (globalLoading) globalLoading.classList.remove('active');
    }

    // --- Data Management ---
    // 获取所有数据（从内存缓存读取）
    function getAllData() {
        return cachedData;
    }

    // 获取某天数据
    function getDayData(dateStr) {
        return cachedData[dateStr] || {
            weight: null,
            meals: [],
            sleep: { start: '', end: '' },
            activities: [],
            todos: [] // 新增待办事项
        };
    }

    // 更新某天数据并保存到云端
    async function updateDayData(dateStr, updater) {
        if (!cachedData[dateStr]) {
            cachedData[dateStr] = {
                weight: null,
                meals: [],
                sleep: { start: '', end: '' },
                activities: [],
                todos: []
            };
        }
        // 如果旧数据没有 todos 字段，初始化它
        if (!cachedData[dateStr].todos) {
            cachedData[dateStr].todos = [];
        }

        updater(cachedData[dateStr]);
        
        // 更新 UI 避免等待云端请求时的卡顿感
        updateAll();
        
        // 异步保存到云端
        await saveDataToCloud();
    }

    // 获取展示用体重 (带单位)
    function getDisplayWeight(weightKg) {
        if (!weightKg) return '--';
        if (currentWeightUnit === 'jin') {
            return (parseFloat(weightKg) * 2).toFixed(1) + ' 斤';
        }
        return weightKg + ' kg';
    }

    // --- Core Render Logic ---
    function updateAll() {
        renderCalendar();
        renderCurrentDateData();
        renderCharts();
    }

    // 1. 渲染日历
    function renderCalendar() {
        calendarDays.innerHTML = '';
        const year = currentDate.getFullYear();
        const month = currentDate.getMonth();
        
        calendarMonthYear.textContent = `${year}年${month + 1}月`;
        
        const firstDay = new Date(year, month, 1).getDay(); // 本月第一天是星期几
        const daysInMonth = new Date(year, month + 1, 0).getDate(); // 本月天数
        
        const todayStr = formatDate(new Date());
        const allData = getAllData();

        // 填充空白
        for (let i = 0; i < firstDay; i++) {
            const emptyDiv = document.createElement('div');
            emptyDiv.className = 'day empty';
            calendarDays.appendChild(emptyDiv);
        }

        // 填充日期
        for (let i = 1; i <= daysInMonth; i++) {
            const dayDiv = document.createElement('div');
            dayDiv.className = 'day';
            dayDiv.textContent = i;
            
            const thisDateStr = formatDate(new Date(year, month, i));
            
            if (thisDateStr === todayStr) {
                dayDiv.classList.add('today');
            }
            if (thisDateStr === selectedDateStr) {
                dayDiv.classList.add('selected');
            }

            // 检查是否有未完成的待办事项
            if (allData[thisDateStr] && allData[thisDateStr].todos && allData[thisDateStr].todos.some(t => !t.done)) {
                const thisDateObj = new Date(year, month, i);
                const todayObj = new Date();
                todayObj.setHours(0, 0, 0, 0);

                if (thisDateObj >= todayObj) {
                    dayDiv.classList.add('has-todo-future');
                } else {
                    dayDiv.classList.add('has-todo-past');
                }
            }

            dayDiv.addEventListener('click', () => {
                selectedDateStr = thisDateStr;
                updateAll();
            });

            calendarDays.appendChild(dayDiv);
        }
    }

    function changeMonth(delta) {
        currentDate.setMonth(currentDate.getMonth() + delta);
        renderCalendar();
    }

    // 2. 渲染选中日期的数据
    function renderCurrentDateData() {
        const todayStr = formatDate(new Date());
        let titleText = formatDisplayDate(selectedDateStr);
        if (selectedDateStr === todayStr) {
            titleText += ' (今天)';
            todoDateDisplay.textContent = '今天';
        } else {
            todoDateDisplay.textContent = `${parseInt(selectedDateStr.split('-')[1])}月${parseInt(selectedDateStr.split('-')[2])}日`;
        }
        
        currentDateTitle.textContent = `${titleText} 的记录`;
        
        const dayData = getDayData(selectedDateStr);

        // Todos
        todoList.innerHTML = '';
        if (dayData.todos && dayData.todos.length > 0) {
            dayData.todos.forEach(todo => {
                const li = document.createElement('li');
                if (todo.done && editingTodoId !== todo.id) li.classList.add('done');
                
                if (editingTodoId === todo.id) {
                    li.innerHTML = `
                        <input type="text" id="edit-todo-${todo.id}" value="${todo.text}" class="inline-edit-input" style="flex:1; margin-right:10px;">
                        <div class="item-actions">
                            <button class="btn-icon" onclick="saveEditTodo(${todo.id})"><i class="fas fa-check"></i></button>
                            <button class="btn-icon delete" onclick="cancelEditTodo()"><i class="fas fa-times"></i></button>
                        </div>
                    `;
                } else {
                    li.innerHTML = `
                        <input type="checkbox" ${todo.done ? 'checked' : ''} onchange="toggleTodo(${todo.id})">
                        <span class="todo-text">${todo.text}</span>
                        <div class="item-actions">
                            <button class="btn-icon" onclick="editTodo(${todo.id})"><i class="fas fa-edit"></i></button>
                            <button class="btn-icon delete" onclick="deleteTodo(${todo.id})"><i class="fas fa-times"></i></button>
                        </div>
                    `;
                }
                todoList.appendChild(li);
            });
        } else {
            todoList.innerHTML = '<li style="justify-content:center; color:var(--text-muted); background:transparent;">暂无待办事项</li>';
        }

        // Weight
        if (dayData.weight) {
            weightDisplay.textContent = getDisplayWeight(dayData.weight);
            // 输入框始终保存为 kg 的值，但如果需要，可以在输入框旁边加提示，
            // 简单起见，输入框的值还是显示原 kg，或者输入框也转换？
            // 需求说的是“体重表”切换，所以录入区可以根据单位动态切换
            if (currentWeightUnit === 'jin') {
                weightInput.value = (parseFloat(dayData.weight) * 2).toFixed(1);
                document.querySelector('.unit').textContent = '斤';
            } else {
                weightInput.value = dayData.weight;
                document.querySelector('.unit').textContent = 'kg';
            }
            deleteWeightBtn.style.display = 'inline-flex';
        } else {
            weightDisplay.textContent = currentWeightUnit === 'jin' ? '-- 斤' : '-- kg';
            weightInput.value = '';
            document.querySelector('.unit').textContent = currentWeightUnit === 'jin' ? '斤' : 'kg';
            deleteWeightBtn.style.display = 'none';
        }

        // Sleep
        if (dayData.sleep && dayData.sleep.start && dayData.sleep.end) {
            const duration = calculateSleepDuration(dayData.sleep.start, dayData.sleep.end);
            sleepDisplay.textContent = `共 ${duration} 小时`;
            sleepTimeInput.value = dayData.sleep.start;
            wakeTimeInput.value = dayData.sleep.end;
            deleteSleepBtn.style.display = 'inline-flex';
        } else {
            sleepDisplay.textContent = '--';
            sleepTimeInput.value = '';
            wakeTimeInput.value = '';
            deleteSleepBtn.style.display = 'none';
        }

        // Meals
        mealList.innerHTML = '';
        if (dayData.meals.length > 0) {
            const sortedMeals = [...dayData.meals].sort((a, b) => a.time.localeCompare(b.time));
            sortedMeals.forEach(meal => {
                const li = document.createElement('li');
                if (editingMealId === meal.id) {
                    li.innerHTML = `
                        <div class="item-content" style="display:flex; gap:5px; flex:1; align-items:center;">
                            <span class="item-time">${meal.time}</span>
                            <input type="text" id="edit-meal-${meal.id}" value="${meal.food}" class="inline-edit-input" style="flex:1;">
                        </div>
                        <div class="item-actions">
                            <button class="btn-icon" onclick="saveEditMeal(${meal.id})"><i class="fas fa-check"></i></button>
                            <button class="btn-icon delete" onclick="cancelEditMeal()"><i class="fas fa-times"></i></button>
                        </div>
                    `;
                } else {
                    li.innerHTML = `
                        <div class="item-content">
                            <span class="item-time">${meal.time}</span>
                            <span title="${meal.food}">${meal.food}</span>
                        </div>
                        <div class="item-actions">
                            <button class="btn-icon" onclick="editMeal(${meal.id})"><i class="fas fa-edit"></i></button>
                            <button class="btn-icon delete" onclick="deleteMeal(${meal.id})"><i class="fas fa-trash-alt"></i></button>
                        </div>
                    `;
                }
                mealList.appendChild(li);
            });
        }

        // Activities
        activityList.innerHTML = '';
        if (dayData.activities.length > 0) {
            dayData.activities.forEach(activity => {
                const li = document.createElement('li');
                if (editingActivityId === activity.id) {
                    li.innerHTML = `
                        <input type="text" id="edit-activity-${activity.id}" value="${activity.content}" class="inline-edit-input" style="flex:1; margin-right:10px;">
                        <div class="item-actions">
                            <button class="btn-icon" onclick="saveEditActivity(${activity.id})"><i class="fas fa-check"></i></button>
                            <button class="btn-icon delete" onclick="cancelEditActivity()"><i class="fas fa-times"></i></button>
                        </div>
                    `;
                } else {
                    li.innerHTML = `
                        <div class="item-content">
                            <span title="${activity.content}">${activity.content}</span>
                        </div>
                        <div class="item-actions">
                            <button class="btn-icon" onclick="editActivity(${activity.id})"><i class="fas fa-edit"></i></button>
                            <button class="btn-icon delete" onclick="deleteActivity(${activity.id})"><i class="fas fa-trash-alt"></i></button>
                        </div>
                    `;
                }
                activityList.appendChild(li);
            });
        }
    }

    // 3. 渲染图表
    function renderCharts() {
        const allData = getAllData();
        const labels = [];
        const weightData = [];
        const sleepStartData = [];
        const sleepEndData = [];

        // 获取 5.19 - 6.29 之间的数据
        const year = new Date().getFullYear();
        const startDate = new Date(year, 4, 19); // 5月19日 (month 是从0开始的)
        const endDate = new Date(year, 5, 29);   // 6月29日
        
        for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
            const dStr = formatDate(d);
            
            // x轴标签 (MM-DD)
            labels.push(`${d.getMonth() + 1}-${d.getDate()}`);
            
            const dayData = allData[dStr];
            if (dayData) {
                if (dayData.weight) {
                    let val = parseFloat(dayData.weight);
                    if (currentWeightUnit === 'jin') val = val * 2;
                    weightData.push(val);
                } else {
                    weightData.push(null);
                }

                if (dayData.sleep && dayData.sleep.start && dayData.sleep.end) {
                    sleepStartData.push(timeToFloat(dayData.sleep.start, true));
                    sleepEndData.push(timeToFloat(dayData.sleep.end, false));
                } else {
                    sleepStartData.push(null);
                    sleepEndData.push(null);
                }
            } else {
                weightData.push(null);
                sleepStartData.push(null);
                sleepEndData.push(null);
            }
        }

        // 绘制体重图表
        const weightCtx = document.getElementById('weight-chart').getContext('2d');
        const weightLabel = currentWeightUnit === 'jin' ? '体重 (斤)' : '体重 (kg)';
        const yMin = currentWeightUnit === 'jin' ? 100 : 50;
        const yMax = currentWeightUnit === 'jin' ? 150 : 75;

        if (weightChartInstance) {
            weightChartInstance.data.labels = labels;
            weightChartInstance.data.datasets[0].data = weightData;
            weightChartInstance.data.datasets[0].label = weightLabel;
            weightChartInstance.options.scales.y.suggestedMin = yMin;
            weightChartInstance.options.scales.y.suggestedMax = yMax;
            weightChartInstance.update('none'); // 'none' 可以避免重新执行加载动画
        } else {
            weightChartInstance = new Chart(weightCtx, {
                type: 'line',
                data: {
                    labels: labels,
                    datasets: [{
                        label: weightLabel,
                        data: weightData,
                        borderColor: '#6366f1',
                        backgroundColor: 'rgba(99, 102, 241, 0.1)',
                        borderWidth: 2,
                        pointRadius: 3,
                        fill: true,
                        spanGaps: true, // 连接空数据点
                        tension: 0.3 // 平滑曲线
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { display: false } },
                    scales: { y: { suggestedMin: yMin, suggestedMax: yMax } }
                }
            });
        }

        // 绘制睡眠图表
        const sleepCtx = document.getElementById('sleep-chart').getContext('2d');
        if (sleepChartInstance) {
            sleepChartInstance.data.labels = labels;
            sleepChartInstance.data.datasets[0].data = sleepEndData;
            sleepChartInstance.data.datasets[1].data = sleepStartData;
            sleepChartInstance.update('none');
        } else {
            sleepChartInstance = new Chart(sleepCtx, {
                type: 'line',
                data: {
                    labels: labels,
                    datasets: [
                        {
                            label: '起床时间',
                            data: sleepEndData,
                            borderColor: '#f59e0b',
                            backgroundColor: 'rgba(245, 158, 11, 0.1)',
                            borderWidth: 2,
                            pointRadius: 3,
                            fill: false,
                            spanGaps: true,
                            tension: 0.3
                        },
                        {
                            label: '昨晚入睡',
                            data: sleepStartData,
                            borderColor: '#3b82f6',
                            backgroundColor: 'rgba(59, 130, 246, 0.1)',
                            borderWidth: 2,
                            pointRadius: 3,
                            fill: false,
                            spanGaps: true,
                            tension: 0.3
                        }
                    ]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: {
                            display: true,
                            position: 'top',
                            labels: {
                                usePointStyle: true,
                                boxWidth: 6,
                                boxHeight: 6,
                                font: {
                                    size: 11
                                }
                            }
                        },
                        tooltip: {
                            callbacks: {
                                label: function(context) {
                                    return `${context.dataset.label}: ${floatToTime(context.raw)}`;
                                }
                            }
                        }
                    },
                    scales: {
                        y: {
                            title: {
                                display: true,
                                text: '时间点'
                            },
                            ticks: {
                                callback: function(value) {
                                    return floatToTime(value);
                                }
                            }
                        }
                    }
                }
            });
        }
    }

    // --- Action Handlers ---

    // Todos
    function addTodo() {
        const text = todoInput.value.trim();
        if (!text) return;
        updateDayData(selectedDateStr, data => {
            data.todos.push({ id: Date.now(), text: text, done: false });
        });
        todoInput.value = '';
    }

    window.toggleTodo = function(id) {
        updateDayData(selectedDateStr, data => {
            const todo = data.todos.find(t => t.id === id);
            if (todo) todo.done = !todo.done;
        });
    }

    window.editTodo = function(id) {
        editingTodoId = id;
        renderCurrentDateData();
    }

    window.cancelEditTodo = function() {
        editingTodoId = null;
        renderCurrentDateData();
    }

    window.saveEditTodo = function(id) {
        const input = document.getElementById(`edit-todo-${id}`);
        if (input && input.value.trim() !== '') {
            updateDayData(selectedDateStr, data => {
                const t = data.todos.find(t => t.id === id);
                if (t) t.text = input.value.trim();
            });
        }
        editingTodoId = null;
        updateAll();
    }

    window.deleteTodo = function(id) {
        updateDayData(selectedDateStr, data => {
            data.todos = data.todos.filter(t => t.id !== id);
        });
    }

    // Weight
    function saveWeight() {
        const weight = weightInput.value.trim();
        if (!weight) return;
        updateDayData(selectedDateStr, data => {
            // 存入 localstorage 的统一是 kg
            let finalKg = parseFloat(weight);
            if (currentWeightUnit === 'jin') {
                finalKg = finalKg / 2;
            }
            data.weight = finalKg.toFixed(1);
        });
    }

    function deleteWeight() {
        updateDayData(selectedDateStr, data => {
            data.weight = null;
        });
    }

    // Sleep
    function saveSleep() {
        const start = sleepTimeInput.value;
        const end = wakeTimeInput.value;
        if (!start || !end) {
            alert('请填写完整的入睡和起床时间');
            return;
        }
        updateDayData(selectedDateStr, data => {
            data.sleep = { start, end };
        });
    }

    function deleteSleep() {
        updateDayData(selectedDateStr, data => {
            data.sleep = { start: '', end: '' };
        });
    }

    // Meal
    function addMeal() {
        const time = mealTimeInput.value;
        const food = mealFoodInput.value.trim();
        if (!time || !food) {
            alert('请填写进食时间和内容');
            return;
        }
        updateDayData(selectedDateStr, data => {
            if (!data.meals) data.meals = [];
            data.meals.push({ id: Date.now(), time, food });
        });
        
        mealTimeInput.value = '';
        mealFoodInput.value = '';
    }

    window.editMeal = function(id) {
        editingMealId = id;
        renderCurrentDateData();
    }

    window.cancelEditMeal = function() {
        editingMealId = null;
        renderCurrentDateData();
    }

    window.saveEditMeal = function(id) {
        const input = document.getElementById(`edit-meal-${id}`);
        if (input && input.value.trim() !== '') {
            updateDayData(selectedDateStr, data => {
                const m = data.meals.find(m => m.id === id);
                if (m) m.food = input.value.trim();
            });
        }
        editingMealId = null;
        updateAll();
    }

    window.deleteMeal = function(id) {
        updateDayData(selectedDateStr, data => {
            data.meals = data.meals.filter(m => m.id !== id);
        });
    }

    // Activity
    function addActivity() {
        const content = activityInput.value.trim();
        if (!content) return;
        updateDayData(selectedDateStr, data => {
            data.activities.push({ id: Date.now(), content });
        });
        activityInput.value = '';
    }

    window.editActivity = function(id) {
        editingActivityId = id;
        renderCurrentDateData();
    }

    window.cancelEditActivity = function() {
        editingActivityId = null;
        renderCurrentDateData();
    }

    window.saveEditActivity = function(id) {
        const input = document.getElementById(`edit-activity-${id}`);
        if (input && input.value.trim() !== '') {
            updateDayData(selectedDateStr, data => {
                const a = data.activities.find(a => a.id === id);
                if (a) a.content = input.value.trim();
            });
        }
        editingActivityId = null;
        updateAll();
    }

    window.deleteActivity = function(id) {
        updateDayData(selectedDateStr, data => {
            data.activities = data.activities.filter(a => a.id !== id);
        });
    }

    // --- History Modal Logic ---
    function openHistoryModal() {
        renderHistoryList();
        historyModal.classList.add('show');
    }

    function closeHistoryModal() {
        historyModal.classList.remove('show');
    }

    function renderHistoryList() {
        historyList.innerHTML = '';
        const allData = getAllData();
        
        const year = new Date().getFullYear();
        const startDate = new Date(year, 4, 19); // 5.19
        const endDate = new Date(year, 5, 29);   // 6.29

        let hasAnyData = false;

        const weightUnitStr = currentWeightUnit === 'jin' ? '斤' : 'kg';
        const table = document.createElement('table');
        table.className = 'history-table';
        table.innerHTML = `
            <thead>
                <tr>
                    <th style="width: 8%;">日期</th>
                    <th style="width: 10%; white-space: nowrap;">体重 <span style="font-weight: normal; color: var(--text-muted);">(${weightUnitStr})</span></th>
                    <th style="width: 10%;">入睡</th>
                    <th style="width: 10%;">起床</th>
                    <th style="width: 32%;">饮食</th>
                    <th style="width: 30%;">其他活动</th>
                </tr>
            </thead>
            <tbody></tbody>
        `;
        const tbody = table.querySelector('tbody');

        // 倒序遍历（从今天往回看更符合直觉）
        for (let d = new Date(endDate); d >= startDate; d.setDate(d.getDate() - 1)) {
            const dStr = formatDate(d);
            const dayData = allData[dStr];

            // 检查这一天是否有任何记录
            if (!dayData) continue;
            const hasWeight = !!dayData.weight;
            const hasSleep = dayData.sleep && dayData.sleep.start && dayData.sleep.end;
            const hasMeals = dayData.meals && dayData.meals.length > 0;
            const hasActivities = dayData.activities && dayData.activities.length > 0;

            if (!hasWeight && !hasSleep && !hasMeals && !hasActivities) continue;

            hasAnyData = true;

            const tr = document.createElement('tr');
            
            // 日期
            const tdDate = document.createElement('td');
            const [y, m, d_str] = dStr.split('-');
            tdDate.textContent = `${parseInt(m)}.${parseInt(d_str)}`;
            tr.appendChild(tdDate);

            // 体重
            const tdWeight = document.createElement('td');
            if (hasWeight) {
                tdWeight.textContent = currentWeightUnit === 'jin' ? (parseFloat(dayData.weight) * 2).toFixed(1) : dayData.weight;
            } else {
                tdWeight.textContent = '--';
            }
            tr.appendChild(tdWeight);

            // 入睡
            const tdSleepStart = document.createElement('td');
            tdSleepStart.textContent = hasSleep ? dayData.sleep.start : '--';
            tr.appendChild(tdSleepStart);

            // 起床
            const tdSleepEnd = document.createElement('td');
            tdSleepEnd.textContent = hasSleep ? dayData.sleep.end : '--';
            tr.appendChild(tdSleepEnd);

            // 饮食
            const tdMeals = document.createElement('td');
            if (hasMeals) {
                const sortedMeals = [...dayData.meals].sort((a, b) => a.time.localeCompare(b.time));
                tdMeals.innerHTML = sortedMeals.map(m => `<div style="margin-bottom:4px; line-height:1.4;">${m.time} ${m.food}</div>`).join('');
            } else {
                tdMeals.textContent = '--';
            }
            tr.appendChild(tdMeals);

            // 其他活动
            const tdActivities = document.createElement('td');
            if (hasActivities) {
                tdActivities.innerHTML = dayData.activities.map(a => `<div style="margin-bottom:4px; line-height:1.4;">${a.content}</div>`).join('');
            } else {
                tdActivities.textContent = '--';
            }
            tr.appendChild(tdActivities);

            tbody.appendChild(tr);
        }

        if (hasAnyData) {
            historyList.appendChild(table);
        } else {
            historyList.innerHTML = '<div class="empty-state">暂无记录</div>';
        }
    }
});
