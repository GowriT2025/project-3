import express from 'express';
import cors from 'cors';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import dotenv from 'dotenv';
import connectDB from './config/database.js';
import Note from './models/Note.js';
import { uploadToCloudinary, deleteFromCloudinary } from './config/cloudinary.js';

// Load environment variables
dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

// Connect to database
connectDB();

// Middleware
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:5174',
  credentials: true
}));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Serve static files from uploads directory
app.use('/uploads', express.static('uploads'));

// File upload configuration for memory storage (for Cloudinary)
const upload = multer({ 
  storage: multer.memoryStorage(),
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

// API Routes

// GET /api/notes - Get all uploaded notes
app.get('/api/notes', async (req, res) => {
  try {
    const { subject, type, uploadedBy } = req.query;
    let filter = {};
    
    if (subject) filter.subject = subject;
    if (type) filter.fileType = type;
    if (uploadedBy) filter.uploadedBy = uploadedBy;
    
    const notes = await Note.find(filter).sort({ uploadDate: -1 });
    res.json(notes);
  } catch (error) {
    console.error('Error fetching notes:', error);
    res.status(500).json({ error: 'Failed to fetch notes' });
  }
});

// POST /api/upload-notes - Upload new notes
app.post('/api/upload-notes', upload.array('files'), async (req, res) => {
  try {
    const { 
      type, 
      description, 
      youtubeLink, 
      subjectId, 
      subjectName, 
      courseName, 
      semester, 
      uploadedBy,
      title 
    } = req.body;
    
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ error: 'No files uploaded' });
    }

    if (!uploadedBy) {
      return res.status(400).json({ error: 'User information is required' });
    }

    const uploadedNotes = [];

    for (const file of req.files) {
      try {
        // Upload file to Cloudinary
        const fileName = `${Date.now()}-${file.originalname}`;
        const cloudinaryResult = await uploadToCloudinary(file.buffer, fileName);

        // Create note document
        const note = new Note({
          title: title || file.originalname,
          subject: subjectName || 'General',
          subjectId: subjectId || 'general',
          courseName: courseName || 'General Course',
          semester: semester || '1',
          description: description || '',
          fileUrl: cloudinaryResult.url,
          fileName: file.originalname,
          fileSize: file.size,
          fileType: type || 'notes',
          youtubeLink: youtubeLink || '',
          uploadedBy: uploadedBy
        });

        await note.save();
        uploadedNotes.push(note);
      } catch (uploadError) {
        console.error('Error uploading file:', uploadError);
        // Continue with other files even if one fails
      }
    }

    if (uploadedNotes.length === 0) {
      return res.status(500).json({ error: 'Failed to upload any files' });
    }

    res.json({ 
      message: `${uploadedNotes.length} notes uploaded successfully`, 
      notes: uploadedNotes 
    });
  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({ error: 'Failed to upload notes' });
  }
});

// DELETE /api/notes/:id - Delete a note
app.delete('/api/notes/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { uploadedBy } = req.body;
    
    const note = await Note.findById(id);
    
    if (!note) {
      return res.status(404).json({ error: 'Note not found' });
    }
    
    // Check if user is authorized to delete
    if (note.uploadedBy !== uploadedBy) {
      return res.status(403).json({ error: 'Unauthorized: You can only delete your own notes' });
    }
    
    // Delete file from Cloudinary
    if (note.fileUrl) {
      const publicId = note.fileUrl.split('/').pop().split('.')[0];
      await deleteFromCloudinary(publicId);
    }
    
    // Delete note from database
    await Note.findByIdAndDelete(id);
    
    res.json({ message: 'Note deleted successfully' });
  } catch (error) {
    console.error('Delete error:', error);
    res.status(500).json({ error: 'Failed to delete note' });
  }
});

// Legacy endpoints for backward compatibility

// GET /api/files - Get all uploaded files (redirect to notes)
app.get('/api/files', async (req, res) => {
  try {
    const notes = await Note.find().sort({ uploadDate: -1 });
    // Transform notes to old format for compatibility
    const files = notes.map(note => ({
      id: note._id,
      name: note.fileName,
      type: note.fileType,
      subjectId: note.subjectId,
      subjectName: note.subject,
      courseName: note.courseName,
      semester: note.semester,
      size: note.fileSize,
      uploadDate: note.uploadDate,
      description: note.description,
      fileUrl: note.fileUrl,
      youtubeLink: note.youtubeLink,
      uploadedBy: note.uploadedBy
    }));
    res.json(files);
  } catch (error) {
    console.error('Error fetching files:', error);
    res.status(500).json({ error: 'Failed to fetch files' });
  }
});

// POST /api/files - Upload files (same implementation as upload-notes)
app.post('/api/files', upload.array('files'), async (req, res) => {
  try {
    const { 
      type, 
      description, 
      youtubeLink, 
      subjectId, 
      subjectName, 
      courseName, 
      semester, 
      uploadedBy,
      title 
    } = req.body;
    
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ error: 'No files uploaded' });
    }

    if (!uploadedBy) {
      return res.status(400).json({ error: 'User information is required' });
    }

    const uploadedNotes = [];

    for (const file of req.files) {
      try {
        // Upload file to Cloudinary (or local storage)
        const fileName = `${Date.now()}-${file.originalname}`;
        const cloudinaryResult = await uploadToCloudinary(file.buffer, fileName);

        // Create note document
        const note = await Note.create({
          title: title || file.originalname,
          subject: subjectName || 'General',
          subjectId: subjectId || 'general',
          courseName: courseName || 'General Course',
          semester: semester || '1',
          description: description || '',
          fileUrl: cloudinaryResult.url,
          fileName: file.originalname,
          fileSize: file.size,
          fileType: type || 'notes',
          youtubeLink: youtubeLink || '',
          uploadedBy: uploadedBy
        });

        uploadedNotes.push(note);
      } catch (uploadError) {
        console.error('Error uploading file:', uploadError);
        // Continue with other files even if one fails
      }
    }

    if (uploadedNotes.length === 0) {
      return res.status(500).json({ error: 'Failed to upload any files' });
    }

    res.json({ 
      message: `${uploadedNotes.length} files uploaded successfully`, 
      files: uploadedNotes 
    });
  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({ error: 'Failed to upload files' });
  }
});

// DELETE /api/files/:id - Delete file (same implementation as notes)
app.delete('/api/files/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { uploadedBy } = req.body;
    
    const note = await Note.findById(id);
    
    if (!note) {
      return res.status(404).json({ error: 'File not found' });
    }
    
    // Check if user is authorized to delete
    if (note.uploadedBy !== uploadedBy) {
      return res.status(403).json({ error: 'Unauthorized: You can only delete your own files' });
    }
    
    // Delete file from Cloudinary
    if (note.fileUrl) {
      const publicId = note.fileUrl.split('/').pop().split('.')[0];
      await deleteFromCloudinary(publicId);
    }
    
    // Delete note from database
    await Note.findByIdAndDelete(id);
    
    res.json({ message: 'File deleted successfully' });
  } catch (error) {
    console.error('Delete error:', error);
    res.status(500).json({ error: 'Failed to delete file' });
  }
});

// Events endpoints (keeping existing functionality for now)
let events = [];

// GET /api/events - Get all events
app.get('/api/events', (req, res) => {
    res.json(events);
});

// POST /api/events - Create event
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

// DELETE /api/events/:id - Delete event
app.delete('/api/events/:id', (req, res) => {
    try {
        const { id } = req.params;
        const { postedBy } = req.body;
        
        const eventIndex = events.findIndex(event => event.id === id);
        
        if (eventIndex === -1) {
            return res.status(404).json({ error: 'Event not found' });
        }
        
        const event = events[eventIndex];
        
        if (event.postedBy !== postedBy) {
            return res.status(403).json({ error: 'Unauthorized: You can only delete your own events' });
        }
        
        events.splice(eventIndex, 1);
        
        res.json({ message: 'Event deleted successfully' });
    } catch (error) {
        console.error('Delete error:', error);
        res.status(500).json({ error: 'Failed to delete event' });
    }
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    message: 'EduCampus API is running',
    timestamp: new Date().toISOString()
  });
});

// Error handling middleware
app.use((error, req, res, next) => {
  console.error('Unhandled error:', error);
  res.status(500).json({ 
    error: 'Internal server error',
    message: process.env.NODE_ENV === 'development' ? error.message : 'Something went wrong'
  });
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// Start server
app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    console.log('API endpoints:');
    console.log('  GET /api/notes - Get all notes');
    console.log('  POST /api/upload-notes - Upload notes');
    console.log('  DELETE /api/notes/:id - Delete note');
    console.log('  GET /api/files - Get all files (legacy)');
    console.log('  POST /api/files - Upload files (legacy)');
    console.log('  DELETE /api/files/:id - Delete file (legacy)');
    console.log('  GET /api/events - Get all events');
    console.log('  POST /api/events - Create event');
    console.log('  DELETE /api/events/:id - Delete event');
    console.log('  GET /api/health - Health check');
});
