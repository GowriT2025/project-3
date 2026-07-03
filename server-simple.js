import express from 'express';
import cors from 'cors';
import multer from 'multer';
import path from 'path';
import fs from 'fs';

const app = express();
const PORT = 3001;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve static files from uploads directory
app.use('/uploads', express.static('uploads'));

// Ensure uploads directory exists
if (!fs.existsSync('uploads')) {
    fs.mkdirSync('uploads');
}

// File upload configuration
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, 'uploads/');
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, uniqueSuffix + '-' + file.originalname);
    }
});

const upload = multer({ 
    storage: storage,
    limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
    fileFilter: (req, file, cb) => {
        const allowedTypes = /pdf|doc|docx|ppt|pptx|jpg|jpeg|png/;
        const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
        const mimetype = allowedTypes.test(file.mimetype);
        
        if (mimetype && extname) {
            return cb(null, true);
        } else {
            cb(new Error('Invalid file type. Only PDF, DOC, DOCX, PPT, PPTX, JPG, PNG allowed.'));
        }
    }
});

// In-memory storage for demo (in production, use a database like MongoDB)
let uploadedFiles = [];
let events = [];

// API Routes

// Get all uploaded files
app.get('/api/files', (req, res) => {
    res.json(uploadedFiles);
});

// Get all notes (alias for files)
app.get('/api/notes', (req, res) => {
    res.json(uploadedFiles);
});

// Upload file
app.post('/api/files', upload.array('files'), (req, res) => {
    try {
        const { type, description, youtubeLink, subjectId, subjectName, courseName, semester, uploadedBy } = req.body;
        
        if (!req.files || req.files.length === 0) {
            return res.status(400).json({ error: 'No files uploaded' });
        }

        const newFiles = req.files.map(file => ({
            id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
            name: file.originalname,
            type: type || 'notes',
            subjectId: subjectId || 'demo-subject',
            subjectName: subjectName || 'Demo Subject',
            courseName: courseName || 'demo-course',
            semester: semester || 'demo-semester',
            size: file.size,
            uploadDate: new Date().toISOString(),
            description: description || '',
            fileUrl: `/uploads/${file.filename}`,
            youtubeLink: youtubeLink || '',
            uploadedBy: uploadedBy || 'anonymous'
        }));

        uploadedFiles.push(...newFiles);
        
        res.json({ 
            message: 'Files uploaded successfully', 
            files: newFiles 
        });
    } catch (error) {
        console.error('Upload error:', error);
        res.status(500).json({ error: 'Failed to upload files' });
    }
});

// Upload notes (alias for files)
app.post('/api/upload-notes', upload.array('files'), (req, res) => {
    try {
        const { type, description, youtubeLink, subjectId, subjectName, courseName, semester, uploadedBy } = req.body;
        
        if (!req.files || req.files.length === 0) {
            return res.status(400).json({ error: 'No files uploaded' });
        }

        const newFiles = req.files.map(file => ({
            id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
            name: file.originalname,
            type: type || 'notes',
            subjectId: subjectId || 'demo-subject',
            subjectName: subjectName || 'Demo Subject',
            courseName: courseName || 'demo-course',
            semester: semester || 'demo-semester',
            size: file.size,
            uploadDate: new Date().toISOString(),
            description: description || '',
            fileUrl: `/uploads/${file.filename}`,
            youtubeLink: youtubeLink || '',
            uploadedBy: uploadedBy || 'anonymous'
        }));

        uploadedFiles.push(...newFiles);
        
        res.json({ 
            message: 'Notes uploaded successfully', 
            notes: newFiles 
        });
    } catch (error) {
        console.error('Upload error:', error);
        res.status(500).json({ error: 'Failed to upload notes' });
    }
});

// Delete file
app.delete('/api/files/:id', (req, res) => {
    try {
        const { id } = req.params;
        const fileIndex = uploadedFiles.findIndex(file => file.id === id);
        
        if (fileIndex === -1) {
            return res.status(404).json({ error: 'File not found' });
        }
        
        // Remove file from array
        uploadedFiles.splice(fileIndex, 1);
        
        res.json({ message: 'File deleted successfully' });
    } catch (error) {
        console.error('Delete error:', error);
        res.status(500).json({ error: 'Failed to delete file' });
    }
});

// Delete note (alias for files)
app.delete('/api/notes/:id', (req, res) => {
    try {
        const { id } = req.params;
        const fileIndex = uploadedFiles.findIndex(file => file.id === id);
        
        if (fileIndex === -1) {
            return res.status(404).json({ error: 'Note not found' });
        }
        
        // Remove file from array
        uploadedFiles.splice(fileIndex, 1);
        
        res.json({ message: 'Note deleted successfully' });
    } catch (error) {
        console.error('Delete error:', error);
        res.status(500).json({ error: 'Failed to delete note' });
    }
});

// Get all events
app.get('/api/events', (req, res) => {
    res.json(events);
});

// Create event
app.post('/api/events', (req, res) => {
    try {
        const { title, description, date, time, location, organizer, registrationLink, posterUrl, category, postedBy } = req.body;
        
        const newEvent = {
            id: Date.now().toString(),
            title,
            description,
            date,
            time,
            location,
            organizer,
            registrationLink: registrationLink || '',
            posterUrl: posterUrl || '',
            category: category || 'other',
            createdAt: new Date().toISOString(),
            postedBy: postedBy || 'anonymous'
        };

        events.unshift(newEvent);
        
        res.json({ 
            message: 'Event created successfully', 
            event: newEvent 
        });
    } catch (error) {
        console.error('Event creation error:', error);
        res.status(500).json({ error: 'Failed to create event' });
    }
});

// Delete event
app.delete('/api/events/:id', (req, res) => {
    try {
        const { id } = req.params;
        const eventIndex = events.findIndex(event => event.id === id);
        
        if (eventIndex === -1) {
            return res.status(404).json({ error: 'Event not found' });
        }
        
        events.splice(eventIndex, 1);
        
        res.json({ message: 'Event deleted successfully' });
    } catch (error) {
        console.error('Delete error:', error);
        res.status(500).json({ error: 'Failed to delete event' });
    }
});

// Start server
app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    console.log('API endpoints:');
    console.log('  GET /api/files - Get all uploaded files');
    console.log('  POST /api/files - Upload files');
    console.log('  DELETE /api/files/:id - Delete uploaded file');
    console.log('  GET /api/notes - Get all notes');
    console.log('  POST /api/upload-notes - Upload notes');
    console.log('  DELETE /api/notes/:id - Delete note');
    console.log('  GET /api/events - Get all events');
    console.log('  POST /api/events - Create event');
    console.log('  DELETE /api/events/:id - Delete event');
});
